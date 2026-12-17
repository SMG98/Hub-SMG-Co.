import "server-only";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { cifrar, decifrar } from "@/lib/cifra";

/**
 * Conexão com a API oficial do Mercado Livre (OAuth 2.0).
 *
 * O Mercado Turbo não tem API aberta para clientes: ele mesmo lê estes dados da API do
 * Mercado Livre. O HUB faz o mesmo, direto na fonte.
 */

/** Pode ser trocado só para testes (servidor falso). */
const API = process.env.ML_API_URL || "https://api.mercadolibre.com";
const AUTORIZAR = "https://auth.mercadolivre.com.br/authorization";

/**
 * Endereço para onde o Mercado Livre manda a pessoa depois de autorizar. Precisa ser https
 * e igual ao cadastrado no aplicativo. Rodando no Mac (http://localhost) o HUB não recebe essa
 * volta sozinho, então usamos uma página fixa e a pessoa cola o endereço no HUB.
 * example.com (domínio reservado pela IANA) mantém o endereço com o código na barra;
 * o Google não serve: redireciona na hora e o "code=" some.
 * Com o HUB num domínio próprio, defina ML_REDIRECT_URI=https://<domínio>/mercado-livre/retorno.
 */
export const REDIRECT_URI = process.env.ML_REDIRECT_URI || "https://example.com/";
export const RETORNO_AUTOMATICO = REDIRECT_URI.endsWith("/mercado-livre/retorno");

export class ErroMl extends Error {
  constructor(msg: string, readonly status?: number) { super(msg); }
}

// ------------------------------------------------------------ Aplicativo ---

export async function aplicativo() {
  const [a] = await db.select().from(schema.mlAplicativo).where(eq(schema.mlAplicativo.id, 1));
  return a ? { clientId: a.clientId, clientSecret: decifrarOuNulo(a.clientSecret) } : null;
}

function decifrarOuNulo(v: string) {
  try { return decifrar(v); } catch { return null; }
}

export async function salvarAplicativo(clientId: string, clientSecret: string) {
  const valores = { clientId, clientSecret: cifrar(clientSecret) };
  await db.insert(schema.mlAplicativo).values({ id: 1, ...valores })
    .onConflictDoUpdate({ target: schema.mlAplicativo.id, set: valores });
}

export function linkAutorizacao(clientId: string, state: string) {
  const u = new URL(AUTORIZAR);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", clientId);
  u.searchParams.set("redirect_uri", REDIRECT_URI);
  u.searchParams.set("state", state);
  return u.toString();
}

// ---------------------------------------------------------------- Tokens ---

type RespostaToken = { access_token: string; refresh_token?: string; expires_in: number; user_id: number };

async function pedirToken(params: Record<string, string>): Promise<RespostaToken> {
  const r = await fetch(`${API}/oauth/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams(params),
    cache: "no-store",
  });
  const corpo = await r.json().catch(() => ({}));
  if (!r.ok) {
    const motivo = String(corpo.message || corpo.error || r.statusText);
    throw new ErroMl(traduzirErroToken(motivo), r.status);
  }
  return corpo as RespostaToken;
}

function traduzirErroToken(m: string) {
  if (/redirect_uri/i.test(m)) return `O endereço de retorno do aplicativo no Mercado Livre precisa ser exatamente ${REDIRECT_URI}`;
  if (/invalid_client|client/i.test(m)) return "App ID ou Chave secreta não conferem. Copie de novo do DevCenter do Mercado Livre.";
  if (/invalid_grant|expired|code/i.test(m)) return "Esse código já foi usado ou expirou (vale poucos minutos). Clique em Autorizar de novo.";
  return `O Mercado Livre recusou: ${m}`;
}

/** Troca o código da autorização pelos tokens e liga a conta à loja. */
export async function conectar(lojaId: string, code: string, buscarDesde: Date) {
  const app = await aplicativo();
  if (!app?.clientSecret) throw new ErroMl("Cadastre o App ID e a Chave secreta primeiro.");
  const t = await pedirToken({
    grant_type: "authorization_code", client_id: app.clientId, client_secret: app.clientSecret,
    code, redirect_uri: REDIRECT_URI,
  });
  if (!t.refresh_token) {
    throw new ErroMl("O aplicativo não tem a permissão offline_access. No DevCenter, marque todos os escopos e autorize de novo.");
  }
  const eu = await fetch(`${API}/users/me`, { headers: { authorization: `Bearer ${t.access_token}` }, cache: "no-store" })
    .then((r) => r.json()).catch(() => ({}));

  const [existente] = await db.select({ mlUserId: schema.mlContas.mlUserId })
    .from(schema.mlContas).where(eq(schema.mlContas.lojaId, lojaId));
  // Outra conta do ML na mesma loja: começa do zero para não misturar vendas.
  if (existente && existente.mlUserId !== String(t.user_id)) {
    await db.delete(schema.pedidosMl).where(eq(schema.pedidosMl.lojaId, lojaId));
    await db.delete(schema.mlAdsDia).where(eq(schema.mlAdsDia.lojaId, lojaId));
    await db.delete(schema.mlCobrancas).where(eq(schema.mlCobrancas.lojaId, lojaId));
    await db.delete(schema.mlContas).where(eq(schema.mlContas.lojaId, lojaId));
  }

  const valores = {
    mlUserId: String(t.user_id),
    apelido: typeof eu.nickname === "string" ? eu.nickname : null,
    accessToken: cifrar(t.access_token),
    refreshToken: cifrar(t.refresh_token),
    expiraEm: new Date(Date.now() + t.expires_in * 1000),
    ultimoErro: null,
    // Permissões podem ter mudado: relê Ads e faturamento na próxima rodada.
    custosSync: null, advertiserId: null, adsErro: null, faturamentoErro: null,
    faturaLidas: {}, faturaProxima: null,
  };
  await db.insert(schema.mlContas).values({ lojaId, buscarDesde, ...valores })
    .onConflictDoUpdate({ target: schema.mlContas.lojaId, set: valores });
}

export async function desconectar(lojaId: string) {
  await db.delete(schema.mlContas).where(eq(schema.mlContas.lojaId, lojaId));
}

/**
 * Token válido da loja. O do ML dura 6 horas; antes de vencer, renova.
 * O refresh token só pode ser usado uma vez, então a renovação trava a linha
 * (FOR UPDATE) para duas abas não renovarem ao mesmo tempo.
 */
export async function tokenValido(lojaId: string): Promise<string> {
  return db.transaction(async (tx) => {
    const [c] = await tx.select().from(schema.mlContas)
      .where(eq(schema.mlContas.lojaId, lojaId)).for("update");
    if (!c) throw new ErroMl("Mercado Livre não conectado.");
    if (c.expiraEm.getTime() - Date.now() > 5 * 60_000) return decifrar(c.accessToken);

    const app = await aplicativo();
    if (!app?.clientSecret) throw new ErroMl("Chave secreta do aplicativo ilegível. Cadastre de novo.");
    let t: RespostaToken;
    try {
      t = await pedirToken({
        grant_type: "refresh_token", client_id: app.clientId, client_secret: app.clientSecret,
        refresh_token: decifrar(c.refreshToken),
      });
    } catch (e) {
      if (e instanceof ErroMl && e.status && e.status < 500) {
        throw new ErroMl("A autorização do Mercado Livre expirou ou foi revogada. Clique em Reconectar.", 401);
      }
      throw e;
    }
    await tx.update(schema.mlContas).set({
      accessToken: cifrar(t.access_token),
      refreshToken: t.refresh_token ? cifrar(t.refresh_token) : c.refreshToken,
      expiraEm: new Date(Date.now() + t.expires_in * 1000),
    }).where(eq(schema.mlContas.lojaId, lojaId));
    return t.access_token;
  });
}

/** GET na API do ML com o token da loja; tenta de novo se o ML pedir calma (429) ou falhar (5xx). */
export async function getMl<T>(lojaId: string, caminho: string, tentativas = 3, cabecalhos: Record<string, string> = {}): Promise<T> {
  const token = await tokenValido(lojaId);
  for (let n = 1; ; n++) {
    const r = await fetch(`${API}${caminho}`, {
      headers: { authorization: `Bearer ${token}`, accept: "application/json", ...cabecalhos },
      cache: "no-store",
    });
    if (r.ok) return r.json() as Promise<T>;
    if ((r.status === 429 || r.status >= 500) && n < tentativas) {
      await new Promise((ok) => setTimeout(ok, 1500 * n));
      continue;
    }
    if (r.status === 401) {
      // Token recusado antes da hora: força renovação na próxima chamada.
      await db.update(schema.mlContas).set({ expiraEm: sql`now()` }).where(eq(schema.mlContas.lojaId, lojaId));
    }
    const corpo = await r.json().catch(() => ({}));
    throw new ErroMl(`Mercado Livre respondeu ${r.status} em ${caminho.split("?")[0]}: ${corpo.message ?? r.statusText}`, r.status);
  }
}

import "server-only";
import { createHmac } from "node:crypto";
import { asc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { cifrar, decifrar } from "@/lib/cifra";

/**
 * Conexão com a API oficial da Shopee (Shopee Open Platform, API v2).
 *
 * Toda chamada leva uma assinatura HMAC-SHA256 feita com a Partner Key do aplicativo:
 * - chamadas do aplicativo: partner_id + caminho + timestamp
 * - chamadas da loja:        partner_id + caminho + timestamp + access_token + shop_id
 */

/** Pode ser trocado só para testes (servidor falso). */
const API = process.env.SHOPEE_API_URL || "https://partner.shopeemobile.com";

/**
 * Para onde a Shopee manda a pessoa depois de autorizar. Rodando no Mac (http://localhost)
 * o HUB não recebe essa volta sozinho, então usamos uma página fixa (example.com, reservada
 * pela IANA, que mantém o código na barra) e a pessoa cola o endereço no HUB.
 * Com o HUB num domínio próprio, defina SHOPEE_REDIRECT_URI=https://<domínio>/shopee/retorno.
 */
export const REDIRECT_URI = process.env.SHOPEE_REDIRECT_URI || "https://example.com/";
export const RETORNO_AUTOMATICO = REDIRECT_URI.endsWith("/shopee/retorno");

export class ErroShopee extends Error {
  constructor(msg: string, readonly status?: number, readonly codigo?: string) { super(msg); }
}

const agora = () => Math.floor(Date.now() / 1000);
const assinar = (chave: string, base: string) => createHmac("sha256", chave).update(base).digest("hex");

// ------------------------------------------------------------ Aplicativo ---

export async function aplicativo() {
  const [a] = await db.select().from(schema.shopeeAplicativo).where(eq(schema.shopeeAplicativo.id, 1));
  if (!a) return null;
  let partnerKey: string | null = null;
  try { partnerKey = decifrar(a.partnerKey); } catch { /* SESSION_SECRET mudou */ }
  return { partnerId: a.partnerId, partnerKey };
}

export async function salvarAplicativo(partnerId: string, partnerKey: string) {
  const valores = { partnerId, partnerKey: cifrar(partnerKey) };
  await db.insert(schema.shopeeAplicativo).values({ id: 1, ...valores })
    .onConflictDoUpdate({ target: schema.shopeeAplicativo.id, set: valores });
}

async function aplicativoOuErro() {
  const app = await aplicativo();
  if (!app?.partnerKey) throw new ErroShopee("Cadastre o Partner ID e a Partner Key primeiro.");
  return app as { partnerId: string; partnerKey: string };
}

/** Link da tela de autorização da Shopee. Vale 5 minutos, por isso é gerado na hora do clique. */
export function linkAutorizacao(partnerId: string, partnerKey: string) {
  const caminho = "/api/v2/shop/auth_partner";
  const ts = agora();
  const u = new URL(API + caminho);
  u.searchParams.set("partner_id", partnerId);
  u.searchParams.set("timestamp", String(ts));
  u.searchParams.set("sign", assinar(partnerKey, `${partnerId}${caminho}${ts}`));
  u.searchParams.set("redirect", REDIRECT_URI);
  return u.toString();
}

// ---------------------------------------------------------------- Tokens ---

type RespostaToken = {
  access_token: string; refresh_token: string; expire_in: number;
  error?: string; message?: string;
};

async function pedirToken(caminho: string, corpo: Record<string, unknown>): Promise<RespostaToken> {
  const app = await aplicativoOuErro();
  const ts = agora();
  const u = new URL(API + caminho);
  u.searchParams.set("partner_id", app.partnerId);
  u.searchParams.set("timestamp", String(ts));
  u.searchParams.set("sign", assinar(app.partnerKey, `${app.partnerId}${caminho}${ts}`));
  const r = await fetch(u, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ ...corpo, partner_id: Number(app.partnerId) }),
    cache: "no-store",
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) throw new ErroShopee(traduzirErroToken(String(d.error || r.statusText), String(d.message || "")), r.status, d.error);
  return d as RespostaToken;
}

function traduzirErroToken(erro: string, msg: string) {
  const t = `${erro} ${msg}`;
  if (/sign|partner|wrong_partner/i.test(t)) return "Partner ID ou Partner Key não conferem. Copie de novo do Shopee Open Platform (use as chaves de produção, “Live”).";
  if (/code|expired|invalid_param|used/i.test(t)) return "Esse código já foi usado ou expirou (vale 10 minutos). Clique em Autorizar de novo.";
  return `A Shopee recusou: ${msg || erro}`;
}

/** Primeira venda que o HUB busca: o mês mais antigo da loja no financeiro (no máximo 12 meses). */
async function inicioDaBusca(lojaId: string) {
  const [l] = await db.select({ data: schema.lancamentos.data }).from(schema.lancamentos)
    .where(eq(schema.lancamentos.lojaId, lojaId)).orderBy(asc(schema.lancamentos.data)).limit(1);
  const limite = new Date(Date.now() - 360 * 86_400_000);
  const d = l ? new Date(`${l.data.slice(0, 7)}-01T00:00:00-03:00`) : limite;
  return d < limite ? limite : d;
}

/** Lê o código e a loja que a Shopee devolve no endereço (…?code=…&shop_id=…). */
export function lerRetorno(texto: string) {
  const t = texto.trim();
  const code = t.match(/[?&]code=([^&#\s]+)/)?.[1];
  const shopId = t.match(/[?&]shop_id=(\d+)/)?.[1];
  return code && shopId ? { code: decodeURIComponent(code), shopId } : null;
}

/** Troca o código da autorização pelos tokens e liga a loja da Shopee à loja do HUB. */
export async function conectar(lojaId: string, code: string, shopId: string) {
  const t = await pedirToken("/api/v2/auth/token/get", { code, shop_id: Number(shopId) });

  const [existente] = await db.select({ shopId: schema.shopeeContas.shopId })
    .from(schema.shopeeContas).where(eq(schema.shopeeContas.lojaId, lojaId));
  // Outra loja da Shopee na mesma loja do HUB: começa do zero para não misturar vendas.
  if (existente && existente.shopId !== shopId) {
    await db.delete(schema.pedidosShopee).where(eq(schema.pedidosShopee.lojaId, lojaId));
    await db.delete(schema.shopeeAdsDia).where(eq(schema.shopeeAdsDia.lojaId, lojaId));
    await db.delete(schema.shopeeContas).where(eq(schema.shopeeContas.lojaId, lojaId));
  }

  const valores = {
    shopId,
    accessToken: cifrar(t.access_token),
    refreshToken: cifrar(t.refresh_token),
    expiraEm: new Date(Date.now() + t.expire_in * 1000),
    ultimoErro: null,
    adsSync: null, adsErro: null,
  };
  await db.insert(schema.shopeeContas).values({ lojaId, buscarDesde: await inicioDaBusca(lojaId), ...valores })
    .onConflictDoUpdate({ target: schema.shopeeContas.lojaId, set: valores });

  // Nome da loja e até quando vale a autorização (só para mostrar; falha aqui não impede nada).
  try {
    const info = await getShopee<{ shop_name?: string; expire_time?: number }>(lojaId, "/api/v2/shop/get_shop_info");
    await db.update(schema.shopeeContas).set({
      nome: info.shop_name ?? null,
      autorizacaoAte: info.expire_time ? new Date(info.expire_time * 1000) : null,
    }).where(eq(schema.shopeeContas.lojaId, lojaId));
  } catch { /* segue sem o nome */ }
}

export async function desconectar(lojaId: string) {
  await db.delete(schema.shopeeContas).where(eq(schema.shopeeContas.lojaId, lojaId));
}

/**
 * Token válido da loja. O da Shopee dura 4 horas; antes de vencer, renova.
 * A renovação devolve um refresh token novo e o antigo deixa de valer, então ela trava
 * a linha (FOR UPDATE) para duas abas não renovarem ao mesmo tempo.
 */
async function tokenValido(lojaId: string): Promise<{ token: string; shopId: string }> {
  return db.transaction(async (tx) => {
    const [c] = await tx.select().from(schema.shopeeContas)
      .where(eq(schema.shopeeContas.lojaId, lojaId)).for("update");
    if (!c) throw new ErroShopee("Shopee não conectada.");
    if (c.expiraEm.getTime() - Date.now() > 5 * 60_000) return { token: decifrar(c.accessToken), shopId: c.shopId };

    let t: RespostaToken;
    try {
      t = await pedirToken("/api/v2/auth/access_token/get", {
        refresh_token: decifrar(c.refreshToken), shop_id: Number(c.shopId),
      });
    } catch (e) {
      if (e instanceof ErroShopee && !/busy|system|inner/i.test(e.codigo ?? "") && (e.codigo || (e.status && e.status < 500))) {
        throw new ErroShopee("A autorização da Shopee expirou ou foi revogada. Clique em Reconectar.", 401);
      }
      throw e;
    }
    await tx.update(schema.shopeeContas).set({
      accessToken: cifrar(t.access_token),
      refreshToken: cifrar(t.refresh_token),
      expiraEm: new Date(Date.now() + t.expire_in * 1000),
    }).where(eq(schema.shopeeContas.lojaId, lojaId));
    return { token: t.access_token, shopId: c.shopId };
  });
}

/**
 * Chamada da loja na API da Shopee (GET), já assinada. Devolve o campo `response`.
 * Tenta de novo se a Shopee pedir calma ou falhar.
 */
export async function getShopee<T>(lojaId: string, caminho: string, params: Record<string, string | number> = {}, tentativas = 3): Promise<T> {
  const app = await aplicativoOuErro();
  const { token, shopId } = await tokenValido(lojaId);
  for (let n = 1; ; n++) {
    const ts = agora();
    const u = new URL(API + caminho);
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));
    u.searchParams.set("partner_id", app.partnerId);
    u.searchParams.set("timestamp", String(ts));
    u.searchParams.set("access_token", token);
    u.searchParams.set("shop_id", shopId);
    u.searchParams.set("sign", assinar(app.partnerKey, `${app.partnerId}${caminho}${ts}${token}${shopId}`));

    const r = await fetch(u, { headers: { accept: "application/json" }, cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    if (r.ok && !d.error) return (d.response ?? {}) as T;

    const erro = String(d.error || "");
    const calma = r.status === 429 || r.status >= 500 || /busy|too_many|rate|limit|inner|system/i.test(erro);
    if (calma && n < tentativas) {
      await new Promise((ok) => setTimeout(ok, 1500 * n));
      continue;
    }
    if (/access_token|auth/i.test(erro) || r.status === 401) {
      // Token recusado antes da hora: força renovação na próxima chamada.
      await db.update(schema.shopeeContas).set({ expiraEm: sql`now()` }).where(eq(schema.shopeeContas.lojaId, lojaId));
    }
    throw new ErroShopee(`Shopee respondeu ${erro || r.status} em ${caminho}: ${d.message || r.statusText}`, r.status, erro || undefined);
  }
}

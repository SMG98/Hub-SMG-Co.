import "server-only";
import { cookies } from "next/headers";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { ErroMl, conectar } from "./conta";

export const COOKIE_STATE = "hub_ml_state";

/** Primeira venda que o HUB busca: o mês mais antigo da loja no financeiro (no máximo 12 meses). */
async function inicioDaBusca(lojaId: string) {
  const [l] = await db.select({ data: schema.lancamentos.data }).from(schema.lancamentos)
    .where(eq(schema.lancamentos.lojaId, lojaId)).orderBy(asc(schema.lancamentos.data)).limit(1);
  const limite = new Date(Date.now() - 360 * 86_400_000);
  const d = l ? new Date(`${l.data.slice(0, 7)}-01T00:00:00-03:00`) : limite;
  return d < limite ? limite : d;
}

/** Lê o código que o Mercado Livre devolve (endereço inteiro ou só o código). */
export function lerCodigo(texto: string) {
  const t = texto.trim();
  const m = t.match(/[?&]code=([^&#\s]+)/);
  const s = t.match(/[?&]state=([^&#\s]+)/);
  if (m) return { code: decodeURIComponent(m[1]), state: s ? decodeURIComponent(s[1]) : null };
  if (/^TG-[\w-]+$/.test(t)) return { code: t, state: null };
  return null;
}

export async function concluirComCodigo(lojaId: string, code: string, state: string | null) {
  const jar = await cookies();
  const esperado = jar.get(COOKIE_STATE)?.value;
  if (state && esperado && state !== esperado) {
    throw new ErroMl("Esse endereço é de outra tentativa. Clique em Autorizar de novo.");
  }
  await conectar(lojaId, code, await inicioDaBusca(lojaId));
  jar.delete(COOKIE_STATE);
}


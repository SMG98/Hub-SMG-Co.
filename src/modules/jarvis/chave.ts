import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { cifrar, decifrar } from "@/lib/cifra";

/**
 * Chave da API da Anthropic usada pelo Jarvis. Colada na própria janela do Jarvis
 * (fica cifrada no banco) ou, se preferir, em ANTHROPIC_API_KEY no .env.
 */
const CHAVE = "anthropic_api_key";
const C = schema.configuracoes;

export async function chaveAnthropic(): Promise<string | null> {
  const [r] = await db.select({ valor: C.valor }).from(C).where(eq(C.chave, CHAVE));
  if (r) {
    try { return decifrar(r.valor); } catch { /* SESSION_SECRET mudou: precisa colar de novo */ }
  }
  return process.env.ANTHROPIC_API_KEY?.trim() || null;
}

export async function salvarChaveAnthropic(chave: string) {
  const valor = cifrar(chave);
  await db.insert(C).values({ chave: CHAVE, valor }).onConflictDoUpdate({ target: C.chave, set: { valor } });
}

export async function apagarChaveAnthropic() {
  await db.delete(C).where(eq(C.chave, CHAVE));
}

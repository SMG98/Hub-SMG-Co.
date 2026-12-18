"use server";

import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { conferirSenha, gerarHash } from "@/lib/auth/senha";
import { usuarioAtual } from "@/lib/auth/sessao";

export type EstadoSenha = { erro?: string; ok?: number };

/** O usuário logado troca a própria senha (precisa saber a atual). */
export async function trocarSenha(_: EstadoSenha, form: FormData): Promise<EstadoSenha> {
  const atual = String(form.get("atual") ?? "");
  const nova = String(form.get("nova") ?? "");
  const repetida = String(form.get("repetida") ?? "");

  if (!atual || !nova || !repetida) return { erro: "Preencha os três campos." };
  if (nova.length < 8) return { erro: "A nova senha precisa de pelo menos 8 caracteres." };
  if (nova !== repetida) return { erro: "A nova senha e a confirmação estão diferentes." };
  if (nova === atual) return { erro: "A nova senha precisa ser diferente da atual." };

  const { id } = await usuarioAtual();
  const [u] = await db.select({ senhaHash: schema.usuarios.senhaHash })
    .from(schema.usuarios).where(eq(schema.usuarios.id, id));
  if (!u || !(await conferirSenha(atual, u.senhaHash))) {
    // Mesmo atraso do login, para dificultar tentativa e erro.
    await new Promise((r) => setTimeout(r, 800));
    return { erro: "A senha atual está incorreta." };
  }

  await db.update(schema.usuarios).set({ senhaHash: await gerarHash(nova) }).where(eq(schema.usuarios.id, id));
  return { ok: Date.now() };
}

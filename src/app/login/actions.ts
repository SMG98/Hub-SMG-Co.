"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { conferirSenha } from "@/lib/auth/senha";
import { criarSessao, encerrarSessao } from "@/lib/auth/sessao";

/** `ok` com o nome: a tela de login toca a abertura e leva ao Início. */
export type EstadoLogin = { erro?: string; usuario?: string; ok?: boolean; nome?: string };

export async function entrar(_: EstadoLogin, form: FormData): Promise<EstadoLogin> {
  const usuario = String(form.get("usuario") ?? "").trim().toLowerCase();
  const senha = String(form.get("senha") ?? "");
  if (!usuario || !senha) return { erro: "Preencha usuário e senha.", usuario };

  const [u] = await db.select().from(schema.usuarios).where(eq(schema.usuarios.usuario, usuario));
  const ok = u && u.ativo && (await conferirSenha(senha, u.senhaHash));
  if (!ok) {
    // Atraso fixo para dificultar tentativa e erro.
    await new Promise((r) => setTimeout(r, 800));
    return { erro: "Usuário ou senha incorretos.", usuario };
  }

  await db.update(schema.usuarios).set({ ultimoAcesso: new Date() }).where(eq(schema.usuarios.id, u.id));
  await criarSessao({ usuarioId: u.id, nome: u.nome, papel: u.papel });
  return { ok: true, nome: u.nome, usuario };
}

export async function sair() {
  await encerrarSessao();
  redirect("/login");
}

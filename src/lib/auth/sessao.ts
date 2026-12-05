import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { COOKIE_SESSAO, DURACAO_SESSAO_DIAS, assinarSessao, lerToken, type Sessao } from "./token";

export async function criarSessao(sessao: Sessao) {
  const token = await assinarSessao(sessao);
  (await cookies()).set(COOKIE_SESSAO, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DURACAO_SESSAO_DIAS * 24 * 60 * 60,
  });
}

export async function encerrarSessao() {
  (await cookies()).delete(COOKIE_SESSAO);
}

/**
 * Usuário logado, conferido no banco (desativado = sai na hora).
 * Redireciona para /login se não houver sessão válida.
 */
export const usuarioAtual = cache(async () => {
  const sessao = await lerToken((await cookies()).get(COOKIE_SESSAO)?.value);
  if (!sessao) redirect("/login");
  const [u] = await db
    .select({ id: schema.usuarios.id, nome: schema.usuarios.nome, papel: schema.usuarios.papel, ativo: schema.usuarios.ativo })
    .from(schema.usuarios)
    .where(eq(schema.usuarios.id, sessao.usuarioId));
  if (!u || !u.ativo) redirect("/login");
  return u;
});

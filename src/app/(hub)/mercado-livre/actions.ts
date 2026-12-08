"use server";

import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { db, schema } from "@/db";
import { usuarioAtual } from "@/lib/auth/sessao";
import { lojaAtual } from "@/modules/financeiro/consultas";
import { COOKIE_STATE, concluirComCodigo, lerCodigo } from "@/modules/mercado-livre/autorizacao";
import { aplicativo, desconectar, linkAutorizacao, salvarAplicativo } from "@/modules/mercado-livre/conta";

export type Estado = { erro?: string; ok?: boolean };

async function lojaOuErro() {
  await usuarioAtual();
  const loja = await lojaAtual();
  if (!loja) throw new Error("Nenhuma loja cadastrada.");
  return loja;
}

/** Passo 2: App ID e Chave secreta do aplicativo criado no DevCenter. */
export async function salvarApp(_: Estado, form: FormData): Promise<Estado> {
  await lojaOuErro();
  const clientId = String(form.get("clientId") ?? "").trim();
  const clientSecret = String(form.get("clientSecret") ?? "").trim();
  if (!/^\d{6,}$/.test(clientId)) return { erro: "O App ID é só de números (ex.: 1234567890123456)." };
  if (clientSecret.length < 16 || /\s/.test(clientSecret)) return { erro: "A Chave secreta parece incompleta. Copie de novo, sem espaços." };
  await salvarAplicativo(clientId, clientSecret);
  refresh();
  return { ok: true };
}

/** Passo 3: abre a tela de autorização do Mercado Livre. */
export async function autorizar() {
  await lojaOuErro();
  const app = await aplicativo();
  if (!app) redirect("/mercado-livre");
  const state = randomBytes(16).toString("hex");
  (await cookies()).set(COOKIE_STATE, state, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: 30 * 60, secure: process.env.NODE_ENV === "production",
  });
  redirect(linkAutorizacao(app.clientId, state));
}

/** Passo 4: a pessoa cola o endereço da página que abriu depois de autorizar. */
export async function colarRetorno(_: Estado, form: FormData): Promise<Estado> {
  const loja = await lojaOuErro();
  const lido = lerCodigo(String(form.get("endereco") ?? ""));
  if (!lido) return { erro: "Não achei o código nesse endereço. Copie o endereço inteiro da barra do navegador (ele tem “code=TG-…”)." };
  try {
    await concluirComCodigo(loja.id, lido.code, lido.state);
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
  redirect("/mercado-livre");
}

export async function desconectarConta() {
  const loja = await lojaOuErro();
  await desconectar(loja.id);
  redirect("/mercado-livre");
}

/** Para trocar o App ID / Chave secreta. */
export async function esquecerApp() {
  const loja = await lojaOuErro();
  await desconectar(loja.id);
  await db.delete(schema.mlAplicativo);
  redirect("/mercado-livre");
}

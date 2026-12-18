"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { db, schema } from "@/db";
import { usuarioAtual } from "@/lib/auth/sessao";
import { lojaAtual } from "@/modules/financeiro/consultas";
import { aplicativo, conectar, desconectar, lerRetorno, linkAutorizacao, salvarAplicativo } from "@/modules/shopee/conta";

export type Estado = { erro?: string; ok?: boolean };

async function lojaOuErro() {
  await usuarioAtual();
  const loja = await lojaAtual();
  if (!loja) throw new Error("Nenhuma loja cadastrada.");
  return loja;
}

/** Passo 2: Partner ID e Partner Key do aplicativo criado no Shopee Open Platform. */
export async function salvarApp(_: Estado, form: FormData): Promise<Estado> {
  await lojaOuErro();
  const partnerId = String(form.get("partnerId") ?? "").trim();
  const partnerKey = String(form.get("partnerKey") ?? "").trim();
  if (!/^\d{4,}$/.test(partnerId)) return { erro: "O Partner ID é só de números (ex.: 2012345)." };
  if (partnerKey.length < 20 || /\s/.test(partnerKey)) return { erro: "A Partner Key parece incompleta. Copie de novo, sem espaços." };
  await salvarAplicativo(partnerId, partnerKey);
  refresh();
  return { ok: true };
}

/** Passo 3: abre a tela de autorização da Shopee (o link vale 5 minutos, por isso é feito na hora). */
export async function autorizar() {
  await lojaOuErro();
  const app = await aplicativo();
  if (!app?.partnerKey) redirect("/shopee");
  redirect(linkAutorizacao(app.partnerId, app.partnerKey));
}

/** Passo 4: a pessoa cola o endereço da página que abriu depois de autorizar. */
export async function colarRetorno(_: Estado, form: FormData): Promise<Estado> {
  const loja = await lojaOuErro();
  const lido = lerRetorno(String(form.get("endereco") ?? ""));
  if (!lido) return { erro: "Não achei o código nesse endereço. Copie o endereço inteiro da barra do navegador (ele tem “code=” e “shop_id=”)." };
  try {
    await conectar(loja.id, lido.code, lido.shopId);
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
  redirect("/shopee");
}

export async function desconectarConta() {
  const loja = await lojaOuErro();
  await desconectar(loja.id);
  redirect("/shopee");
}

/** Para trocar o Partner ID / Partner Key. */
export async function esquecerApp() {
  const loja = await lojaOuErro();
  await desconectar(loja.id);
  await db.delete(schema.shopeeAplicativo);
  redirect("/shopee");
}

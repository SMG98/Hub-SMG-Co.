"use server";

import { refresh } from "next/cache";
import { usuarioAtual } from "@/lib/auth/sessao";
import { lerValorBR } from "@/lib/formato";
import { informarSaldo } from "@/modules/financeiro/caixa";
import { lojaAtual } from "@/modules/financeiro/consultas";
import { hojeBR } from "@/modules/financeiro/recorrencias";

export type EstadoSaldo = { erro?: string; salvos?: number };

/** Grava o saldo que está nas contas (ponto de partida do fluxo de caixa futuro). */
export async function salvarSaldo(anterior: EstadoSaldo, form: FormData): Promise<EstadoSaldo> {
  await usuarioAtual();
  const loja = await lojaAtual();
  if (!loja) return { ...anterior, erro: "Nenhuma loja cadastrada." };
  const txt = (k: string, max = 30) => String(form.get(k) ?? "").trim().slice(0, max);

  const bruto = txt("valor");
  const negativo = bruto.startsWith("-");
  const v = lerValorBR(bruto.replace(/^-/, ""));
  if (v === null || v >= 1e12) return { ...anterior, erro: "Confira o valor (ex.: 24.325,56)." };
  const data = txt("data", 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data > hojeBR()) return { ...anterior, erro: "Escolha uma data de hoje ou antes." };

  await informarSaldo(loja.id, data, negativo ? -v : v, txt("obs", 300) || null);
  refresh();
  return { salvos: (anterior.salvos ?? 0) + 1 };
}

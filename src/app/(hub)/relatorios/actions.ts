"use server";

import { refresh } from "next/cache";
import { usuarioAtual } from "@/lib/auth/sessao";
import { lerValorBR, mesValido } from "@/lib/formato";
import { lojaAtual } from "@/modules/financeiro/consultas";
import { CAMPOS_CAIXA, CAMPOS_VALOR, salvarResultadoReal, type DadosResultado } from "@/modules/financeiro/resultado-real";

export type EstadoResultado = { erro?: string; salvos?: number };

/** Grava o resultado real do mês (das vendas ao lucro real), digitado na janela "Resultado real". */
export async function salvarResultado(anterior: EstadoResultado, form: FormData): Promise<EstadoResultado> {
  await usuarioAtual();
  const loja = await lojaAtual();
  if (!loja) return { ...anterior, erro: "Nenhuma loja cadastrada." };
  const txt = (k: string, max = 30) => String(form.get(k) ?? "").trim().slice(0, max);
  const erro = (m: string) => ({ ...anterior, erro: m });

  const mes = txt("mes", 7);
  if (!mesValido(mes)) return erro("Escolha o mês.");

  const dados = { fonte: txt("fonte", 200) || null, obs: txt("obs", 1000) || null } as DadosResultado;
  for (const k of CAMPOS_VALOR) {
    const bruto = txt(k);
    const v = bruto ? lerValorBR(bruto) : 0;
    if (v === null || v >= 1e12) return erro(`Confira o valor de "${ROTULOS[k]}" (ex.: 1.250,90).`);
    dados[k] = v;
  }
  if (!dados.faturamentoBruto) return erro("Digite pelo menos o faturamento bruto do mês.");
  for (const k of CAMPOS_CAIXA) {
    const bruto = txt(k);
    const v = bruto ? lerValorBR(bruto) : null;
    if (bruto && (v === null || v >= 1e12)) return erro(`Confira o valor de "${ROTULOS[k]}".`);
    dados[k] = v;
  }
  const pares = txt("paresVendidos", 9);
  dados.paresVendidos = pares ? Number(pares.replace(/\./g, "")) : null;
  if (dados.paresVendidos !== null && (!Number.isInteger(dados.paresVendidos) || dados.paresVendidos < 0)) {
    return erro("Pares vendidos precisa ser um número inteiro.");
  }

  await salvarResultadoReal(loja.id, mes, dados);
  refresh();
  return { salvos: (anterior.salvos ?? 0) + 1 };
}

const ROTULOS: Record<string, string> = {
  faturamentoBruto: "Faturamento bruto", cancelado: "Cancelado e devolvido", custoProdutos: "Custo dos produtos",
  tarifa: "Tarifa do Mercado Livre", frete: "Frete", imposto: "Imposto", ads: "Mercado Ads",
  despesasOperacao: "Despesas da operação", custosFixos: "Custos fixos", proLabore: "Pró-labore",
  saldoConta: "Na conta", aReceber: "A receber", aPagarFornecedores: "A pagar aos fornecedores",
};

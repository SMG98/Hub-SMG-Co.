import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";

const T = schema.resultadosMes;

/** Campos de valor do fechamento, na ordem da conta (das vendas ao lucro real). */
export const CAMPOS_VALOR = [
  "faturamentoBruto", "cancelado", "custoProdutos", "tarifa", "frete", "imposto",
  "ads", "despesasOperacao", "custosFixos", "proLabore",
] as const;
export const CAMPOS_CAIXA = ["saldoConta", "aReceber", "aPagarFornecedores"] as const;

type Linha = typeof T.$inferSelect;

function calcular(r: Linha) {
  const n = (v: string | null) => (v === null ? null : Number(v));
  const v = Object.fromEntries(CAMPOS_VALOR.map((k) => [k, Number(r[k])])) as Record<(typeof CAMPOS_VALOR)[number], number>;
  const aprovadas = v.faturamentoBruto - v.cancelado;
  const lucroBruto = aprovadas - v.custoProdutos - v.tarifa - v.frete - v.imposto;
  const lucroLiquido = lucroBruto - v.ads - v.despesasOperacao - v.custosFixos;
  const lucroReal = lucroLiquido - v.proLabore;
  const saldoConta = n(r.saldoConta), aReceber = n(r.aReceber), aPagarFornecedores = n(r.aPagarFornecedores);
  const temCaixa = saldoConta !== null || aReceber !== null || aPagarFornecedores !== null;
  return {
    mes: r.mes,
    ...v,
    aprovadas,
    lucroBruto,
    lucroLiquido,
    lucroReal,
    paresVendidos: r.paresVendidos,
    caixa: temCaixa
      ? { saldoConta: saldoConta ?? 0, aReceber: aReceber ?? 0, aPagarFornecedores: aPagarFornecedores ?? 0,
          posicao: (saldoConta ?? 0) + (aReceber ?? 0) - (aPagarFornecedores ?? 0) }
      : null,
    fonte: r.fonte,
    obs: r.obs,
    atualizadoEm: r.atualizadoEm,
  };
}

export type ResultadoReal = ReturnType<typeof calcular>;

/** Resultado real de um mês, se já foi fechado. */
export async function resultadoReal(lojaId: string, mes: string) {
  const [r] = await db.select().from(T).where(and(eq(T.lojaId, lojaId), eq(T.mes, mes)));
  return r ? calcular(r) : null;
}

/** Todos os meses fechados da loja, do mais antigo ao mais recente. */
export async function resultadosReais(lojaId: string) {
  const rows = await db.select().from(T).where(eq(T.lojaId, lojaId)).orderBy(T.mes);
  return rows.map(calcular);
}

export type DadosResultado = {
  [K in (typeof CAMPOS_VALOR)[number]]: number;
} & {
  [K in (typeof CAMPOS_CAIXA)[number]]: number | null;
} & { paresVendidos: number | null; fonte: string | null; obs: string | null };

/** Grava (ou substitui) o fechamento do mês. */
export async function salvarResultadoReal(lojaId: string, mes: string, d: DadosResultado) {
  const valores = {
    ...Object.fromEntries(CAMPOS_VALOR.map((k) => [k, d[k].toFixed(2)])),
    ...Object.fromEntries(CAMPOS_CAIXA.map((k) => [k, d[k] === null ? null : d[k]!.toFixed(2)])),
    paresVendidos: d.paresVendidos,
    fonte: d.fonte,
    obs: d.obs,
  };
  await db.insert(T).values({ lojaId, mes, ...valores })
    .onConflictDoUpdate({ target: [T.lojaId, T.mes], set: { ...valores, atualizadoEm: sql`now()` } });
}

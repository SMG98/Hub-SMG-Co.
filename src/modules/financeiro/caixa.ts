import "server-only";
import { and, desc, eq, gt, gte, lte, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { hojeBR, painelRecorrencias, vencimentoNoMes } from "./recorrencias";
import { resultadosReais } from "./resultado-real";

const L = schema.lancamentos;
const S = schema.saldosCaixa;
const P = schema.pedidosMl;

/** Quantos dias para a frente o HUB projeta. */
export const HORIZONTE = 90;
/** Quantos dias de histórico formam o ritmo "pelo caixa". */
const JANELA_CAIXA = 90;
/** Quantos dias de vendas formam o ritmo "pelas vendas do Mercado Livre". */
const JANELA_VENDAS = 30;

// ---------------------------------------------------------------- Datas ---

const paraData = (d: string) => new Date(`${d}T12:00:00Z`);
/** "2026-12-12" + 3 → "2026-12-15" */
export function somaDias(d: string, n: number) {
  const x = paraData(d);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}
const diasEntre = (de: string, ate: string) => Math.round((paraData(ate).getTime() - paraData(de).getTime()) / 86_400_000);
function somaMes(mes: string, n: number) {
  const [a, m] = mes.split("-").map(Number);
  const t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

// ---------------------------------------------------------------- Saldo ---

export type OrigemSaldo = "informado" | "fechamento" | null;

/** Saldo mais recente que o dono informou (na tela do caixa ou no fechamento do mês). */
async function saldoInformado(lojaId: string): Promise<{ valor: number; data: string; origem: OrigemSaldo; tabelaFalta: boolean }> {
  let tabelaFalta = false;
  let informado: { valor: number; data: string } | null = null;
  try {
    const [s] = await db.select({ valor: S.valor, data: sql<string>`${S.data}::text` }).from(S)
      .where(eq(S.lojaId, lojaId)).orderBy(desc(S.data), desc(S.criadoEm)).limit(1);
    if (s) informado = { valor: Number(s.valor), data: s.data };
  } catch {
    // Banco sem a migração 0005 (falta rodar `npm run db:migrate`): segue com o fechamento do mês.
    tabelaFalta = true;
  }
  // "Na conta" do último fechamento conta como saldo do 1º dia do mês seguinte.
  const fechado = (await resultadosReais(lojaId)).filter((r) => r.caixa && r.caixa.saldoConta).at(-1);
  const doFechamento = fechado?.caixa ? { valor: fechado.caixa.saldoConta, data: `${somaMes(fechado.mes, 1)}-01` } : null;

  if (informado && (!doFechamento || informado.data >= doFechamento.data)) return { ...informado, origem: "informado", tabelaFalta };
  if (doFechamento) return { ...doFechamento, origem: "fechamento", tabelaFalta };
  return { valor: 0, data: "", origem: null, tabelaFalta };
}

/** Guarda o saldo que o dono tem hoje nas contas. */
export async function informarSaldo(lojaId: string, data: string, valor: number, obs: string | null) {
  await db.insert(S).values({ lojaId, data, valor: valor.toFixed(2), obs });
}

// ---------------------------------------------------------------- Ritmo ---

export type BaseProjecao = "caixa" | "vendas";

type Ritmo = {
  base: BaseProjecao;
  /** Média por dia do que entra. */
  entradaDia: number;
  /** Média por dia do que sai fora as contas fixas (fornecedores, Ads, imposto...). */
  saidaDia: number;
  /** Sobra por dia nos melhores e piores trechos do histórico (faixa do gráfico). */
  otimistaDia: number;
  pessimistaDia: number;
  de: string;
  ate: string;
  /** Explicação curta do cálculo, para a tela e para o Jarvis. */
  como: string;
};

/**
 * Ritmo pelo caixa: média das entradas e das saídas variáveis lançadas nos últimos 90 dias
 * (até o último lançamento). Pagamentos das despesas recorrentes ficam de fora da média,
 * porque elas entram na projeção pela data de vencimento.
 */
async function ritmoCaixa(lojaId: string, hoje: string, idsRecorrentes: Set<string>): Promise<Ritmo | null> {
  const [{ ultimo }] = await db.select({ ultimo: sql<string | null>`max(${L.data})::text` }).from(L)
    .where(and(eq(L.lojaId, lojaId), lte(L.data, hoje)));
  if (!ultimo) return null;
  const ate = ultimo;
  const de = somaDias(ate, -(JANELA_CAIXA - 1));
  const rows = await db.select({ id: L.id, tipo: L.tipo, data: sql<string>`${L.data}::text`, valor: L.valor, status: L.status, nf: L.naoFaturamento })
    .from(L).where(and(eq(L.lojaId, lojaId), gte(L.data, de), lte(L.data, ate)));

  const blocos = [0, 0, 0];
  let entradas = 0, saidas = 0;
  for (const r of rows) {
    const v = Number(r.valor);
    const b = Math.min(2, Math.floor(diasEntre(de, r.data) / 30));
    if (r.tipo === "entrada" && !r.nf) { entradas += v; blocos[b] += v; }
    if (r.tipo === "saida" && r.status === "pago" && !idsRecorrentes.has(r.id)) { saidas += v; blocos[b] -= v; }
  }
  return {
    base: "caixa",
    entradaDia: entradas / JANELA_CAIXA,
    saidaDia: saidas / JANELA_CAIXA,
    otimistaDia: Math.max(...blocos) / 30,
    pessimistaDia: Math.min(...blocos) / 30,
    de, ate,
    como: "média do que entrou e saiu da conta nos lançamentos dos últimos 90 dias, fora as contas fixas",
  };
}

/**
 * Ritmo pelas vendas do Mercado Livre: líquido das vendas dos últimos 30 dias (já sem tarifa e frete),
 * menos a parte que vai para produto, imposto, Ads, operação e pró-labore no último mês fechado.
 */
async function ritmoVendas(lojaId: string, hoje: string): Promise<Ritmo | null> {
  const fechado = (await resultadosReais(lojaId)).at(-1);
  if (!fechado) return null;
  const baseFech = fechado.aprovadas - fechado.tarifa - fechado.frete;
  if (baseFech <= 0) return null;
  const fracao = Math.min(1.5, (fechado.custoProdutos + fechado.imposto + fechado.ads + fechado.despesasOperacao + fechado.proLabore) / baseFech);

  const ate = somaDias(hoje, -1);
  const de = somaDias(ate, -(JANELA_VENDAS - 1));
  const dia = sql<string>`to_char(${P.criadoMl} at time zone 'America/Sao_Paulo', 'YYYY-MM-DD')`;
  const rows = await db.select({
    dia,
    liquido: sql<string>`coalesce(sum(${P.total} - ${P.tarifa} - coalesce(${P.frete}, 0)), 0)`,
  }).from(P)
    .where(and(eq(P.lojaId, lojaId), sql`${P.status} not in ('cancelled', 'invalid')`, sql`${dia} between ${de} and ${ate}`))
    .groupBy(dia);
  if (!rows.length) return null;

  const blocos = [0, 0, 0];
  let liquido = 0;
  for (const r of rows) {
    const v = Number(r.liquido);
    liquido += v;
    blocos[Math.min(2, Math.floor(diasEntre(de, r.dia) / 10))] += v;
  }
  const sobra = (v: number) => v * (1 - fracao);
  return {
    base: "vendas",
    entradaDia: liquido / JANELA_VENDAS,
    saidaDia: (liquido / JANELA_VENDAS) * fracao,
    otimistaDia: sobra(Math.max(...blocos) / 10),
    pessimistaDia: sobra(Math.min(...blocos) / 10),
    de, ate,
    como: `líquido das vendas do Mercado Livre dos últimos 30 dias, menos ${Math.round(fracao * 100)}% para produto, imposto, Ads, operação e pró-labore (como no fechamento de ${fechado.mes.slice(5)}/${fechado.mes.slice(2, 4)})`,
  };
}

// ------------------------------------------------------------- Projeção ---

export type ContaProgramada = {
  data: string; descricao: string; valor: number; tipo: "recorrente" | "pendente"; atrasada: boolean;
};

export type DiaProjetado = {
  data: string; saldo: number; otimista: number; pessimista: number; contas: ContaProgramada[];
};

/**
 * Fluxo de caixa dos próximos 90 dias: parte do saldo de hoje, soma a sobra média por dia e
 * desconta as contas fixas (no dia do vencimento) e os lançamentos pendentes.
 */
export async function projecaoCaixa(lojaId: string, pedida?: BaseProjecao) {
  const hoje = hojeBR();
  const recs = await painelRecorrencias(lojaId);
  const idsRecorrentes = new Set(recs.itens.flatMap((r) => r.pagamentos.map((p) => p.id)));

  const [saldo, rCaixa, rVendas] = await Promise.all([
    saldoInformado(lojaId), ritmoCaixa(lojaId, hoje, idsRecorrentes), ritmoVendas(lojaId, hoje),
  ]);
  const disponiveis = [rCaixa && "caixa", rVendas && "vendas"].filter(Boolean) as BaseProjecao[];
  const ritmo = (pedida === "vendas" ? rVendas ?? rCaixa : rCaixa ?? rVendas) ?? null;

  // Saldo de hoje = saldo informado + o que foi lançado depois dele.
  let movimentos = 0;
  if (saldo.origem) {
    const [m] = await db.select({
      v: sql<string>`coalesce(sum(case when ${L.tipo}='entrada' then ${L.valor} when ${L.status}='pago' then -${L.valor} else 0 end), 0)`,
    }).from(L).where(and(eq(L.lojaId, lojaId), gt(L.data, saldo.data), lte(L.data, hoje)));
    movimentos = Number(m.v);
  }
  const saldoHoje = saldo.valor + movimentos;

  // Contas que vão sair: recorrentes ainda não lançadas e lançamentos pendentes.
  const fim = somaDias(hoje, HORIZONTE);
  const contas: ContaProgramada[] = [];
  for (const r of recs.itens.filter((x) => !x.encerrada)) {
    for (let mes = recs.hoje; mes <= fim.slice(0, 7); mes = somaMes(mes, 1)) {
      if (r.inicio && mes < r.inicio) continue;
      if (r.fim && mes > r.fim) break;
      if (r.pagamentos.some((p) => p.mes === mes)) continue; // já lançada (paga ou pendente)
      const venc = vencimentoNoMes(mes, r.dia);
      if (venc > fim) continue;
      const nome = r.descricao.split("|")[0].trim();
      const parcela = r.tipo === "parcelamento" && r.inicio ? ` (${diasEntreMeses(r.inicio, mes) + 1}/${r.parcelas})` : "";
      contas.push({ data: venc < hoje ? hoje : venc, descricao: nome + parcela, valor: r.valor, tipo: "recorrente", atrasada: venc < hoje });
    }
  }
  const pendentes = await db.select({ data: sql<string>`${L.data}::text`, valor: L.valor, descricao: L.descricao })
    .from(L).where(and(eq(L.lojaId, lojaId), eq(L.tipo, "saida"), eq(L.status, "pendente"), lte(L.data, fim)));
  for (const p of pendentes) {
    contas.push({ data: p.data < hoje ? hoje : p.data, descricao: p.descricao?.split("|")[0].trim() || "Conta a pagar", valor: Number(p.valor), tipo: "pendente", atrasada: p.data < hoje });
  }
  contas.sort((a, b) => a.data.localeCompare(b.data) || b.valor - a.valor);

  const sobraDia = ritmo ? ritmo.entradaDia - ritmo.saidaDia : 0;
  const dias: DiaProjetado[] = [];
  let pagas = 0;
  for (let i = 0; i <= HORIZONTE; i++) {
    const data = somaDias(hoje, i);
    const doDia = contas.filter((c) => c.data === data);
    pagas += doDia.reduce((s, c) => s + c.valor, 0);
    dias.push({
      data,
      saldo: saldoHoje + i * sobraDia - pagas,
      otimista: saldoHoje + i * (ritmo?.otimistaDia ?? 0) - pagas,
      pessimista: saldoHoje + i * (ritmo?.pessimistaDia ?? 0) - pagas,
      contas: doDia,
    });
  }

  const menor = dias.reduce((m, d) => (d.saldo < m.saldo ? d : m), dias[0]);
  const marco = (n: number) => {
    const d = dias[n];
    const ate = contas.filter((c) => c.data <= d.data);
    return { dias: n, data: d.data, saldo: d.saldo, otimista: d.otimista, pessimista: d.pessimista, contas: ate.reduce((s, c) => s + c.valor, 0), qtdContas: ate.length };
  };

  return {
    hoje,
    saldo: { ...saldo, movimentos, hoje: saldoHoje },
    ritmo: ritmo ? { ...ritmo, sobraDia } : null,
    disponiveis,
    contas,
    dias,
    marcos: [marco(30), marco(60), marco(90)],
    menor: { data: menor.data, saldo: menor.saldo },
    /** Primeiro dia em que o saldo previsto fica negativo (nulo se não fica). */
    negativoEm: dias.find((d) => d.saldo < 0)?.data ?? null,
  };
}

const diasEntreMeses = (de: string, ate: string) => {
  const [a1, m1] = de.split("-").map(Number);
  const [a2, m2] = ate.split("-").map(Number);
  return (a2 - a1) * 12 + (m2 - m1);
};

export type ProjecaoCaixa = Awaited<ReturnType<typeof projecaoCaixa>>;

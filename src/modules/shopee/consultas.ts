import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";

const P = schema.pedidosShopee;
const FUSO = "America/Sao_Paulo";

/** Data do pedido no horário de Brasília. */
const diaSP = sql<string>`to_char(${P.criadoShopee} at time zone ${sql.raw(`'${FUSO}'`)}, 'YYYY-MM-DD')`;
export const mesSP = sql<string>`to_char(${P.criadoShopee} at time zone ${sql.raw(`'${FUSO}'`)}, 'YYYY-MM')`;
/** Venda que vale: tudo menos não pago e cancelado. */
export const valida = sql`${P.status} not in ('UNPAID', 'CANCELLED')`;
const comRepasse = sql`${valida} and ${P.repasse} is not null`;

export async function situacaoConta(lojaId: string) {
  const C = schema.shopeeContas;
  const [c] = await db.select({
    nome: C.nome, shopId: C.shopId, ultimaSync: C.ultimaSync, cargaConcluida: C.cargaConcluida,
    cargaCursor: C.cargaCursor, buscarDesde: C.buscarDesde, ultimoErro: C.ultimoErro,
    adsSync: C.adsSync, adsErro: C.adsErro, autorizacaoAte: C.autorizacaoAte,
  }).from(C).where(eq(C.lojaId, lojaId));
  if (!c) return null;
  const [{ qtd }] = await db.select({ qtd: sql<number>`count(*)::int` }).from(P).where(eq(P.lojaId, lojaId));
  return { ...c, pedidos: qtd };
}

const somas = {
  pedidos: sql<number>`count(*) filter (where ${valida})::int`,
  bruto: sql<string>`coalesce(sum(${P.total}) filter (where ${valida}),0)`,
  unidades: sql<number>`coalesce(sum(${P.unidades}) filter (where ${valida}),0)::int`,
  /** Só dos pedidos com repasse já lido. */
  tarifas: sql<string>`coalesce(sum(${P.tarifa}) filter (where ${comRepasse}),0)`,
  /** Tudo que a Shopee segura além da tarifa: frete, cupons da loja, ajustes. */
  outros: sql<string>`coalesce(sum(${P.total} - ${P.repasse} - ${P.tarifa}) filter (where ${comRepasse}),0)`,
  repasse: sql<string>`coalesce(sum(${P.repasse}) filter (where ${comRepasse}),0)`,
  semRepasse: sql<number>`count(*) filter (where ${valida} and ${P.repasse} is null)::int`,
  cancelados: sql<number>`count(*) filter (where ${P.status} = 'CANCELLED')::int`,
  valorCancelado: sql<string>`coalesce(sum(${P.total}) filter (where ${P.status} = 'CANCELLED'),0)`,
};

function numeros(r: { [K in keyof typeof somas]: string | number }) {
  const bruto = Number(r.bruto), tarifas = Number(r.tarifas), outros = Number(r.outros);
  const pedidos = Number(r.pedidos);
  return {
    pedidos, unidades: Number(r.unidades), bruto, tarifas, outros, repasse: Number(r.repasse),
    liquido: bruto - tarifas - outros,
    ticket: pedidos ? bruto / pedidos : 0,
    cancelados: Number(r.cancelados), valorCancelado: Number(r.valorCancelado), semRepasse: Number(r.semRepasse),
  };
}

/** Totais de um dia (AAAA-MM-DD) ou de um mês (AAAA-MM), no horário de Brasília. */
export async function resumo(lojaId: string, periodo: string) {
  const filtro = periodo.length === 10 ? sql`${diaSP} = ${periodo}` : sql`${mesSP} = ${periodo}`;
  const [r] = await db.select(somas).from(P).where(and(eq(P.lojaId, lojaId), filtro));
  return numeros(r);
}

export async function mesesComVendas(lojaId: string) {
  const rows = await db.selectDistinct({ mes: mesSP }).from(P).where(eq(P.lojaId, lojaId)).orderBy(desc(mesSP));
  return rows.map((r) => r.mes);
}

/** Vendas por dia do mês. */
export async function porDia(lojaId: string, mes: string) {
  const rows = await db.select({ dia: diaSP, bruto: somas.bruto, pedidos: somas.pedidos })
    .from(P).where(and(eq(P.lojaId, lojaId), sql`${mesSP} = ${mes}`))
    .groupBy(diaSP).orderBy(diaSP);
  return rows.map((r) => ({ dia: r.dia, bruto: Number(r.bruto), pedidos: r.pedidos }));
}

/** Produtos que mais venderam no mês (por valor). */
export async function maisVendidos(lojaId: string, mes: string, limite = 8) {
  const rows = await db.execute<{ titulo: string; qtd: number; total: string; pedidos: number }>(sql`
    select i->>'titulo' as titulo,
           sum((i->>'qtd')::int)::int as qtd,
           sum((i->>'qtd')::numeric * (i->>'preco')::numeric) as total,
           count(distinct ${P.id})::int as pedidos
      from ${P}, jsonb_array_elements(${P.itens}) as i
     where ${P.lojaId} = ${lojaId} and ${sql`${mesSP} = ${mes}`} and ${valida}
     group by 1 order by 3 desc limit ${limite}`);
  return [...rows].map((r) => ({ nome: r.titulo, qtd: Number(r.qtd), total: Number(r.total), pedidos: Number(r.pedidos) }));
}

export async function ultimosPedidos(lojaId: string, limite = 12) {
  const rows = await db.select({
    id: P.orderSn, criado: P.criadoShopee, status: P.status, total: P.total, repasse: P.repasse,
    itens: P.itens, comprador: P.comprador, unidades: P.unidades,
  }).from(P).where(eq(P.lojaId, lojaId)).orderBy(desc(P.criadoShopee)).limit(limite);
  return rows.map((r) => ({ ...r, total: Number(r.total), repasse: r.repasse === null ? null : Number(r.repasse) }));
}

/** Ads do mês: custo e vendas atribuídas. */
export async function adsMes(lojaId: string, mes: string) {
  const A = schema.shopeeAdsDia;
  const [r] = await db.select({
    custo: sql<string>`coalesce(sum(${A.custo}),0)`,
    receita: sql<string>`coalesce(sum(${A.receita}),0)`,
    dias: sql<number>`count(*)::int`,
  }).from(A).where(and(eq(A.lojaId, lojaId), sql`to_char(${A.dia}, 'YYYY-MM') = ${mes}`));
  return { custo: Number(r.custo), receita: Number(r.receita), dias: Number(r.dias) };
}

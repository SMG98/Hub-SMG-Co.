import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";

const P = schema.pedidosMl;
const FUSO = "America/Sao_Paulo";

/** Data do pedido no horário de Brasília. */
const diaSP = sql<string>`to_char(${P.criadoMl} at time zone ${sql.raw(`'${FUSO}'`)}, 'YYYY-MM-DD')`;
const mesSP = sql<string>`to_char(${P.criadoMl} at time zone ${sql.raw(`'${FUSO}'`)}, 'YYYY-MM')`;
/** Venda que vale: tudo menos cancelado/inválido. */
const valida = sql`${P.status} not in ('cancelled', 'invalid')`;

export async function situacaoConta(lojaId: string) {
  const C = schema.mlContas;
  const [c] = await db.select({
    apelido: C.apelido, mlUserId: C.mlUserId, ultimaSync: C.ultimaSync, cargaConcluida: C.cargaConcluida,
    cargaCursor: C.cargaCursor, buscarDesde: C.buscarDesde, ultimoErro: C.ultimoErro,
  }).from(C).where(eq(C.lojaId, lojaId));
  if (!c) return null;
  const [{ qtd }] = await db.select({ qtd: sql<number>`count(*)::int` }).from(P).where(eq(P.lojaId, lojaId));
  return { ...c, pedidos: qtd };
}

const somas = {
  pedidos: sql<number>`count(*) filter (where ${valida})::int`,
  bruto: sql<string>`coalesce(sum(${P.total}) filter (where ${valida}),0)`,
  unidades: sql<number>`coalesce(sum(${P.unidades}) filter (where ${valida}),0)::int`,
  tarifas: sql<string>`coalesce(sum(${P.tarifa}) filter (where ${valida}),0)`,
  frete: sql<string>`coalesce(sum(${P.frete}) filter (where ${valida}),0)`,
  cancelados: sql<number>`count(*) filter (where not ${valida})::int`,
  semFrete: sql<number>`count(*) filter (where ${valida} and ${P.frete} is null and ${P.envioId} is not null)::int`,
  valorCancelado: sql<string>`coalesce(sum(${P.total}) filter (where not ${valida}),0)`,
};

function numeros(r: { semFrete: number; pedidos: number; bruto: string; unidades: number; tarifas: string; frete: string; cancelados: number; valorCancelado: string }) {
  const bruto = Number(r.bruto), tarifas = Number(r.tarifas), frete = Number(r.frete);
  return {
    pedidos: r.pedidos, unidades: r.unidades, bruto, tarifas, frete,
    liquido: bruto - tarifas - frete,
    ticket: r.pedidos ? bruto / r.pedidos : 0,
    cancelados: r.cancelados, valorCancelado: Number(r.valorCancelado), semFrete: r.semFrete,
  };
}

/** Totais de um dia (AAAA-MM-DD) ou de um mês (AAAA-MM), no horário de Brasília. */
export async function resumo(lojaId: string, periodo: string) {
  const filtro = periodo.length === 10 ? sql`${diaSP} = ${periodo}` : sql`${mesSP} = ${periodo}`;
  const [r] = await db.select(somas).from(P).where(and(eq(P.lojaId, lojaId), filtro));
  return numeros(r);
}

/** Hoje e ontem em Brasília (AAAA-MM-DD). */
export function hojeSP() {
  const fmt = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: FUSO });
  return { hoje: fmt(new Date()), ontem: fmt(new Date(Date.now() - 86_400_000)) };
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

/** Vendas por mês (para a tendência). */
export async function porMes(lojaId: string) {
  const rows = await db.select({ mes: mesSP, bruto: somas.bruto, pedidos: somas.pedidos })
    .from(P).where(eq(P.lojaId, lojaId)).groupBy(mesSP).orderBy(mesSP);
  return rows.map((r) => ({ mes: r.mes, bruto: Number(r.bruto), pedidos: r.pedidos }));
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
    id: P.mlOrderId, criado: P.criadoMl, status: P.status, total: P.total, tarifa: P.tarifa, frete: P.frete,
    itens: P.itens, comprador: P.comprador, unidades: P.unidades,
  }).from(P).where(eq(P.lojaId, lojaId)).orderBy(desc(P.criadoMl)).limit(limite);
  return rows.map((r) => ({
    ...r, total: Number(r.total), tarifa: Number(r.tarifa), frete: r.frete === null ? null : Number(r.frete),
  }));
}

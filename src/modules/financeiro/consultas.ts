import { and, eq, gte, lt, sql, desc } from "drizzle-orm";
import { db, schema } from "@/db";

const L = schema.lancamentos;

/** Primeiro dia do mês seguinte a "AAAA-MM", no formato AAAA-MM-DD. */
function proximoMes(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  return m === 12 ? `${a + 1}-01-01` : `${a}-${String(m + 1).padStart(2, "0")}-01`;
}

/** Resultado de caixa por mês (entradas, saídas pagas, a pagar). */
export async function resumoPorMes(lojaId: string) {
  const mes = sql<string>`to_char(${L.data}, 'YYYY-MM')`;
  const rows = await db
    .select({
      mes,
      entradas: sql<string>`coalesce(sum(${L.valor}) filter (where ${L.tipo}='entrada'),0)`,
      faturamento: sql<string>`coalesce(sum(${L.valor}) filter (where ${L.tipo}='entrada' and not ${L.naoFaturamento}),0)`,
      saidasPagas: sql<string>`coalesce(sum(${L.valor}) filter (where ${L.tipo}='saida' and ${L.status}='pago'),0)`,
      aPagar: sql<string>`coalesce(sum(${L.valor}) filter (where ${L.tipo}='saida' and ${L.status}='pendente'),0)`,
    })
    .from(L)
    .where(eq(L.lojaId, lojaId))
    .groupBy(mes)
    .orderBy(mes);
  return rows.map((r) => ({
    mes: r.mes,
    entradas: Number(r.entradas),
    faturamento: Number(r.faturamento),
    saidasPagas: Number(r.saidasPagas),
    aPagar: Number(r.aPagar),
    resultado: Number(r.entradas) - Number(r.saidasPagas),
  }));
}

/** Saídas pagas do mês agrupadas por categoria. */
export async function saidasPorCategoria(lojaId: string, mes: string) {
  return db
    .select({
      categoria: schema.categorias.nome,
      total: sql<string>`sum(${L.valor})`.mapWith(Number),
    })
    .from(L)
    .leftJoin(schema.categorias, eq(L.categoriaId, schema.categorias.id))
    .where(
      and(
        eq(L.lojaId, lojaId),
        eq(L.tipo, "saida"),
        eq(L.status, "pago"),
        gte(L.data, `${mes}-01`),
        lt(L.data, proximoMes(mes)),
      ),
    )
    .groupBy(schema.categorias.nome)
    .orderBy(desc(sql`sum(${L.valor})`));
}

/** Lançamentos do mês com os nomes dos cadastros. */
export async function lancamentosDoMes(lojaId: string, mes: string) {
  return db
    .select({
      id: L.id,
      tipo: L.tipo,
      data: L.data,
      valor: L.valor,
      descricao: L.descricao,
      status: L.status,
      competencia: L.competencia,
      categoria: schema.categorias.nome,
      canal: schema.canais.nome,
      conta: schema.contas.nome,
      meio: schema.meiosPagamento.nome,
      fornecedor: schema.fornecedores.nome,
    })
    .from(L)
    .leftJoin(schema.categorias, eq(L.categoriaId, schema.categorias.id))
    .leftJoin(schema.canais, eq(L.canalId, schema.canais.id))
    .leftJoin(schema.contas, eq(L.contaId, schema.contas.id))
    .leftJoin(schema.meiosPagamento, eq(L.meioId, schema.meiosPagamento.id))
    .leftJoin(schema.fornecedores, eq(L.fornecedorId, schema.fornecedores.id))
    .where(and(eq(L.lojaId, lojaId), gte(L.data, `${mes}-01`), lt(L.data, proximoMes(mes))))
    .orderBy(desc(L.data));
}

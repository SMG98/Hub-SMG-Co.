import "server-only";
import { and, asc, desc, eq, gte, ilike, isNotNull, isNull, lt, or, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { db, schema } from "@/db";

const L = schema.lancamentos;
const { categorias, canais, contas, meiosPagamento, fornecedores } = schema;

/** Primeiro dia do mês seguinte a "AAAA-MM", no formato AAAA-MM-DD. */
function proximoMes(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  return m === 12 ? `${a + 1}-01-01` : `${a}-${String(m + 1).padStart(2, "0")}-01`;
}

const doMes = (mes: string) => and(gte(L.data, `${mes}-01`), lt(L.data, proximoMes(mes)));
const mesDaData = sql<string>`to_char(${L.data}, 'YYYY-MM')`;

// ------------------------------------------------------------------ Loja ---

/**
 * Loja que o HUB está mostrando. Por enquanto só existe a La Tua Boutique;
 * quando entrarem outras lojas, aqui passa a ler a loja escolhida no seletor.
 */
export async function lojaAtual() {
  const [loja] = await db
    .select({ id: schema.lojas.id, nome: schema.lojas.nome, slug: schema.lojas.slug })
    .from(schema.lojas)
    .where(eq(schema.lojas.ativa, true))
    .orderBy(asc(schema.lojas.criadoEm))
    .limit(1);
  return loja ?? null;
}

/** Meses (AAAA-MM) que têm lançamento, do mais recente ao mais antigo. */
export async function mesesComDados(lojaId: string) {
  const rows = await db
    .selectDistinct({ mes: mesDaData })
    .from(L)
    .where(eq(L.lojaId, lojaId))
    .orderBy(desc(mesDaData));
  return rows.map((r) => r.mes);
}

// ---------------------------------------------------------------- Totais ---

const somas = {
  entradas: sql<string>`coalesce(sum(${L.valor}) filter (where ${L.tipo}='entrada'),0)`,
  faturamento: sql<string>`coalesce(sum(${L.valor}) filter (where ${L.tipo}='entrada' and not ${L.naoFaturamento}),0)`,
  saidasPagas: sql<string>`coalesce(sum(${L.valor}) filter (where ${L.tipo}='saida' and ${L.status}='pago'),0)`,
  aPagar: sql<string>`coalesce(sum(${L.valor}) filter (where ${L.tipo}='saida' and ${L.status}='pendente'),0)`,
  qtd: sql<number>`count(*)::int`,
};

type LinhaSomas = { entradas: string; faturamento: string; saidasPagas: string; aPagar: string; qtd: number };

function numeros(r: LinhaSomas) {
  const entradas = Number(r.entradas);
  const faturamento = Number(r.faturamento);
  const saidasPagas = Number(r.saidasPagas);
  return {
    entradas,
    faturamento,
    /** Entradas que não são venda (ex.: resgate da aplicação XP). */
    naoFaturamento: entradas - faturamento,
    saidasPagas,
    aPagar: Number(r.aPagar),
    /** Resultado de caixa: tudo que entrou menos o que foi pago. */
    resultadoCaixa: entradas - saidasPagas,
    /** Resultado real: só faturamento menos o que foi pago. */
    resultado: faturamento - saidasPagas,
    qtd: Number(r.qtd),
  };
}

export type Totais = ReturnType<typeof numeros>;

/** Totais da loja no mês ou, sem mês, no período todo. */
export async function totais(lojaId: string, mes?: string): Promise<Totais> {
  const [r] = await db
    .select(somas)
    .from(L)
    .where(and(eq(L.lojaId, lojaId), mes ? doMes(mes) : undefined));
  return numeros(r);
}

/** Totais mês a mês, do mais antigo ao mais recente. */
export async function resumoPorMes(lojaId: string) {
  const rows = await db
    .select({ mes: mesDaData, ...somas })
    .from(L)
    .where(eq(L.lojaId, lojaId))
    .groupBy(mesDaData)
    .orderBy(mesDaData);
  return rows.map((r) => ({ mes: r.mes, ...numeros(r) }));
}

/** Saídas pagas agrupadas por categoria (no mês, ou no período todo). */
export async function saidasPorCategoria(lojaId: string, mes?: string) {
  const total = sql<string>`sum(${L.valor})`;
  const rows = await db
    .select({ categoriaId: categorias.id, categoria: categorias.nome, total, qtd: sql<number>`count(*)::int` })
    .from(L)
    .leftJoin(categorias, eq(L.categoriaId, categorias.id))
    .where(and(eq(L.lojaId, lojaId), eq(L.tipo, "saida"), eq(L.status, "pago"), mes ? doMes(mes) : undefined))
    .groupBy(categorias.id, categorias.nome)
    .orderBy(desc(total));
  return rows.map((r) => ({ id: r.categoriaId, nome: r.categoria ?? "Sem categoria", total: Number(r.total), qtd: Number(r.qtd) }));
}

/** Entradas agrupadas por canal (no mês, ou no período todo). Não inclui o que não é faturamento. */
export async function entradasPorCanal(lojaId: string, mes?: string) {
  const total = sql<string>`sum(${L.valor})`;
  const rows = await db
    .select({ canalId: canais.id, canal: canais.nome, total, qtd: sql<number>`count(*)::int` })
    .from(L)
    .leftJoin(canais, eq(L.canalId, canais.id))
    .where(and(eq(L.lojaId, lojaId), eq(L.tipo, "entrada"), eq(L.naoFaturamento, false), mes ? doMes(mes) : undefined))
    .groupBy(canais.id, canais.nome)
    .orderBy(desc(total));
  return rows.map((r) => ({ id: r.canalId, nome: r.canal ?? "Sem canal", total: Number(r.total), qtd: Number(r.qtd) }));
}

/** Saídas pagas por categoria × mês. */
export async function saidasCategoriaPorMes(lojaId: string) {
  const rows = await db
    .select({ categoria: categorias.nome, mes: mesDaData, total: sql<string>`sum(${L.valor})` })
    .from(L)
    .leftJoin(categorias, eq(L.categoriaId, categorias.id))
    .where(and(eq(L.lojaId, lojaId), eq(L.tipo, "saida"), eq(L.status, "pago")))
    .groupBy(categorias.nome, mesDaData);
  return rows.map((r) => ({ categoria: r.categoria ?? "Sem categoria", mes: r.mes, total: Number(r.total) }));
}

// ------------------------------------------------------------ Lançamentos ---

export type FiltrosLancamentos = {
  mes?: string;
  tipo?: "entrada" | "saida";
  status?: "pago" | "pendente";
  categoriaId?: string;
  canalId?: string;
  contaId?: string;
  fornecedorId?: string;
  /** Só lançamentos ligados a algum fornecedor. */
  comFornecedor?: boolean;
  busca?: string;
};

/** Lançamentos com os nomes dos cadastros, mais recentes primeiro. */
export async function listarLancamentos(lojaId: string, f: FiltrosLancamentos = {}, limite = 2000) {
  const conds: (SQL | undefined)[] = [eq(L.lojaId, lojaId)];
  if (f.mes) conds.push(doMes(f.mes));
  if (f.tipo) conds.push(eq(L.tipo, f.tipo));
  if (f.status) conds.push(eq(L.status, f.status));
  if (f.categoriaId) conds.push(eq(L.categoriaId, f.categoriaId));
  if (f.canalId) conds.push(eq(L.canalId, f.canalId));
  if (f.contaId) conds.push(eq(L.contaId, f.contaId));
  if (f.fornecedorId) conds.push(eq(L.fornecedorId, f.fornecedorId));
  if (f.comFornecedor) conds.push(isNotNull(L.fornecedorId));
  if (f.busca) {
    const termo = `%${f.busca.replace(/[%_\\]/g, "\\$&")}%`;
    conds.push(or(
      ilike(L.descricao, termo),
      ilike(L.obs, termo),
      ilike(fornecedores.nome, termo),
      sql`exists (select 1 from ${schema.lancamentoProdutos} lp join ${schema.produtos} p on p.id = lp.produto_id
        where lp.lancamento_id = "lancamentos"."id" and p.ref ilike ${termo})`,
    ));
  }

  const rows = await db
    .select({
      id: L.id,
      tipo: L.tipo,
      data: L.data,
      valor: L.valor,
      descricao: L.descricao,
      status: L.status,
      competencia: L.competencia,
      obs: L.obs,
      pedidos: L.pedidos,
      pares: L.pares,
      amostraValor: L.amostraValor,
      link: L.link,
      naoFaturamento: L.naoFaturamento,
      categoriaId: L.categoriaId,
      canalId: L.canalId,
      contaId: L.contaId,
      meioId: L.meioId,
      categoria: categorias.nome,
      canal: canais.nome,
      conta: contas.nome,
      meio: meiosPagamento.nome,
      fornecedor: fornecedores.nome,
      fornecedorId: L.fornecedorId,
      refs: sql<string | null>`(
        select string_agg(p.ref, ', ' order by p.ref)
        from ${schema.lancamentoProdutos} lp join ${schema.produtos} p on p.id = lp.produto_id
        where lp.lancamento_id = "lancamentos"."id")`,
    })
    .from(L)
    .leftJoin(categorias, eq(L.categoriaId, categorias.id))
    .leftJoin(canais, eq(L.canalId, canais.id))
    .leftJoin(contas, eq(L.contaId, contas.id))
    .leftJoin(meiosPagamento, eq(L.meioId, meiosPagamento.id))
    .leftJoin(fornecedores, eq(L.fornecedorId, fornecedores.id))
    .where(and(...conds))
    .orderBy(desc(L.data), desc(L.criadoEm))
    .limit(limite);
  return rows.map((r) => ({ ...r, valor: Number(r.valor), amostraValor: r.amostraValor === null ? null : Number(r.amostraValor) }));
}

export type Lancamento = Awaited<ReturnType<typeof listarLancamentos>>[number];

// -------------------------------------------------------------- Cadastros ---

/** Cadastros que valem para a loja: da empresa toda (loja nula) ou só dela. */
const daLoja = (coluna: AnyPgColumn, lojaId: string) => or(isNull(coluna), eq(coluna, lojaId));

/** Opções para os filtros da lista de lançamentos. */
export async function opcoesDeFiltro(lojaId: string) {
  const [cats, cans, cnts, forns, meios] = await Promise.all([
    db.select({ id: categorias.id, nome: categorias.nome }).from(categorias)
      .where(daLoja(categorias.lojaId, lojaId)).orderBy(categorias.nome),
    db.select({ id: canais.id, nome: canais.nome }).from(canais)
      .where(daLoja(canais.lojaId, lojaId)).orderBy(canais.nome),
    db.select({ id: contas.id, nome: contas.nome }).from(contas)
      .where(daLoja(contas.lojaId, lojaId)).orderBy(contas.nome),
    db.select({ id: fornecedores.id, nome: fornecedores.nome }).from(fornecedores).orderBy(fornecedores.nome),
    db.select({ id: meiosPagamento.id, nome: meiosPagamento.nome }).from(meiosPagamento).orderBy(meiosPagamento.nome),
  ]);
  return { categorias: cats, canais: cans, contas: cnts, fornecedores: forns, meios };
}

/**
 * Quantos lançamentos da loja usam o cadastro e quanto somam.
 * `liga` usa nomes qualificados ("tabela"."id"): numa consulta de uma tabela só o Drizzle
 * escreve só "id", que dentro da subconsulta seria o id do lançamento.
 */
function uso(liga: SQL, lojaId: string, extra: SQL = sql``) {
  return {
    qtd: sql<number>`(select count(*)::int from ${L} where ${L.lojaId} = ${lojaId} and ${liga} ${extra})`,
    total: sql<string>`(select coalesce(sum(${L.valor}),0) from ${L} where ${L.lojaId} = ${lojaId} and ${liga} ${extra})`,
  };
}

/** Todos os cadastros, com quanto cada um foi usado na loja. */
export async function cadastrosComUso(lojaId: string) {
  const pago = sql`and ${L.status} = 'pago'`;
  const P = schema.produtos;
  const R = schema.recorrencias;
  const [cats, cans, cnts, meios, forns, prods, recs] = await Promise.all([
    db.select({ id: categorias.id, nome: categorias.nome, ativo: categorias.ativa,
      ...uso(sql`${L.categoriaId} = "categorias"."id"`, lojaId, pago) })
      .from(categorias).where(daLoja(categorias.lojaId, lojaId)),
    db.select({ id: canais.id, nome: canais.nome, ativo: canais.ativo,
      ...uso(sql`${L.canalId} = "canais"."id"`, lojaId, sql`and not ${L.naoFaturamento}`) })
      .from(canais).where(daLoja(canais.lojaId, lojaId)),
    db.select({ id: contas.id, nome: contas.nome, ativo: contas.ativa,
      ...uso(sql`${L.contaId} = "contas"."id"`, lojaId) })
      .from(contas).where(daLoja(contas.lojaId, lojaId)),
    db.select({ id: meiosPagamento.id, nome: meiosPagamento.nome, ativo: meiosPagamento.ativo,
      ...uso(sql`${L.meioId} = "meios_pagamento"."id"`, lojaId) })
      .from(meiosPagamento),
    db.select({ id: fornecedores.id, nome: fornecedores.nome, ativo: fornecedores.ativo,
      ...uso(sql`${L.fornecedorId} = "fornecedores"."id"`, lojaId, pago) })
      .from(fornecedores),
    db.select({
      id: P.id, ref: P.ref,
      qtd: sql<number>`(select count(*)::int from ${schema.lancamentoProdutos} lp where lp.produto_id = "produtos"."id")`,
      ultima: sql<string | null>`(select max(l.data)::text from ${schema.lancamentoProdutos} lp
        join ${L} l on l.id = lp.lancamento_id where lp.produto_id = "produtos"."id")`,
      fornecedores: sql<string | null>`(select string_agg(distinct f.nome, ', ') from ${schema.lancamentoProdutos} lp
        join ${L} l on l.id = lp.lancamento_id join ${fornecedores} f on f.id = l.fornecedor_id where lp.produto_id = "produtos"."id")`,
    }).from(P).where(eq(P.lojaId, lojaId)).orderBy(P.ref),
    db.select({
      id: R.id, descricao: R.descricao, tipo: R.tipo, valor: R.valor, inicio: R.inicio, fim: R.fim,
      parcelas: R.parcelas, ativa: R.ativa, categoria: categorias.nome,
      qtd: sql<number>`(select count(*)::int from ${L} where ${L.recorrenciaId} = "recorrencias"."id")`,
      ultimoMes: sql<string | null>`(select max(${L.recorrenciaMes}) from ${L} where ${L.recorrenciaId} = "recorrencias"."id")`,
    }).from(R).leftJoin(categorias, eq(R.categoriaId, categorias.id))
      .where(eq(R.lojaId, lojaId)).orderBy(R.descricao),
  ]);
  /** Mais usados primeiro; os sem uso no fim, em ordem alfabética. */
  const n = <T extends { nome: string; qtd: number; total: string }>(rows: T[]) =>
    rows
      .map((r) => ({ ...r, qtd: Number(r.qtd), total: Number(r.total) }))
      .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, "pt-BR"));
  return {
    categorias: n(cats),
    canais: n(cans),
    contas: n(cnts),
    meios: n(meios),
    fornecedores: n(forns),
    produtos: prods.map((p) => ({ ...p, qtd: Number(p.qtd) })),
    recorrencias: recs.map((r) => ({ ...r, valor: Number(r.valor), qtd: Number(r.qtd) })),
  };
}

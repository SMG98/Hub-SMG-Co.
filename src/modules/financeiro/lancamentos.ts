import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type NovoLancamento = typeof schema.lancamentos.$inferInsert;

export class MesFechadoError extends Error {
  constructor(mes: string) {
    super(`O mês ${mes} está fechado. Reabra o mês para lançar ou editar.`);
  }
}

export async function garantirMesAberto(lojaId: string, data: string) {
  const mes = data.slice(0, 7);
  const [fechado] = await db
    .select()
    .from(schema.mesesFechados)
    .where(and(eq(schema.mesesFechados.lojaId, lojaId), eq(schema.mesesFechados.mes, mes)));
  if (fechado) throw new MesFechadoError(mes);
}

/** Cria um lançamento, respeitando meses fechados. */
export async function criarLancamento(dados: NovoLancamento) {
  await garantirMesAberto(dados.lojaId, dados.data);
  const [row] = await db.insert(schema.lancamentos).values(dados).returning();
  return row;
}

/**
 * Lançamento digitado na tela: além dos campos normais, aceita o nome do fornecedor
 * (cria o cadastro se ainda não existir) e as REFs de produto (criadas na loja se faltarem).
 * Tudo numa transação: ou entra inteiro, ou não entra nada.
 */
export async function registrarLancamento(
  dados: Omit<NovoLancamento, "fornecedorId">,
  extras: { fornecedor?: string; refs?: string[] } = {},
) {
  await garantirMesAberto(dados.lojaId, dados.data);
  return db.transaction(async (tx) => {
    const fornecedorId = await idDoFornecedor(tx, extras.fornecedor);
    const [row] = await tx.insert(schema.lancamentos).values({ ...dados, fornecedorId }).returning();
    await ligarRefs(tx, row.id, dados.lojaId, fornecedorId, extras.refs);
    return row;
  });
}

/** Id do fornecedor pelo nome (sem diferenciar maiúsculas); cria o cadastro se não existir. */
export async function idDoFornecedor(tx: Tx, nome?: string | null) {
  const nomeForn = nome?.trim();
  if (!nomeForn) return null;
  const [existe] = await tx.select({ id: schema.fornecedores.id }).from(schema.fornecedores)
    .where(sql`lower(${schema.fornecedores.nome}) = lower(${nomeForn})`).limit(1);
  return existe?.id
    ?? (await tx.insert(schema.fornecedores).values({ nome: nomeForn }).returning({ id: schema.fornecedores.id }))[0].id;
}

/** Liga REFs de produto a um lançamento (cria a REF na loja se faltar). */
export async function ligarRefs(tx: Tx, lancamentoId: string, lojaId: string, fornecedorId: string | null, refs?: string[]) {
  for (const ref of new Set(refs ?? [])) {
    const [p] = await tx.insert(schema.produtos).values({ lojaId, ref, fornecedorId })
      .onConflictDoUpdate({ target: [schema.produtos.lojaId, schema.produtos.ref], set: { ref } })
      .returning({ id: schema.produtos.id });
    await tx.insert(schema.lancamentoProdutos).values({ lancamentoId, produtoId: p.id }).onConflictDoNothing();
  }
}

/**
 * Dá baixa numa conta pendente: passa para "pago" com a data em que foi paga.
 * Confere o mês do vencimento e o mês do pagamento (nenhum dos dois pode estar fechado).
 */
export async function darBaixa(lojaId: string, id: string, dataPagamento: string, extras: { contaId?: string | null; meioId?: string | null } = {}) {
  const L = schema.lancamentos;
  const [l] = await db.select({ data: L.data, status: L.status }).from(L).where(and(eq(L.id, id), eq(L.lojaId, lojaId)));
  if (!l) return null;
  if (l.status === "pago") return l;
  await garantirMesAberto(lojaId, l.data);
  await garantirMesAberto(lojaId, dataPagamento);
  const set: Partial<typeof L.$inferInsert> = { status: "pago", data: dataPagamento };
  if (extras.contaId) set.contaId = extras.contaId;
  if (extras.meioId) set.meioId = extras.meioId;
  const [row] = await db.update(L).set(set).where(and(eq(L.id, id), eq(L.lojaId, lojaId))).returning();
  return row;
}

export async function fecharMes(lojaId: string, mes: string) {
  await db.insert(schema.mesesFechados).values({ lojaId, mes }).onConflictDoNothing();
}

export async function reabrirMes(lojaId: string, mes: string) {
  await db
    .delete(schema.mesesFechados)
    .where(and(eq(schema.mesesFechados.lojaId, lojaId), eq(schema.mesesFechados.mes, mes)));
}

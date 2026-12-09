import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";

export type NovoLancamento = typeof schema.lancamentos.$inferInsert;

export class MesFechadoError extends Error {
  constructor(mes: string) {
    super(`O mês ${mes} está fechado. Reabra o mês para lançar ou editar.`);
  }
}

async function garantirMesAberto(lojaId: string, data: string) {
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
    let fornecedorId: string | null = null;
    const nomeForn = extras.fornecedor?.trim();
    if (nomeForn) {
      const [existe] = await tx.select({ id: schema.fornecedores.id }).from(schema.fornecedores)
        .where(sql`lower(${schema.fornecedores.nome}) = lower(${nomeForn})`).limit(1);
      fornecedorId = existe?.id
        ?? (await tx.insert(schema.fornecedores).values({ nome: nomeForn }).returning({ id: schema.fornecedores.id }))[0].id;
    }

    const [row] = await tx.insert(schema.lancamentos).values({ ...dados, fornecedorId }).returning();

    for (const ref of new Set(extras.refs ?? [])) {
      const [p] = await tx.insert(schema.produtos).values({ lojaId: dados.lojaId, ref, fornecedorId })
        .onConflictDoUpdate({ target: [schema.produtos.lojaId, schema.produtos.ref], set: { ref } })
        .returning({ id: schema.produtos.id });
      await tx.insert(schema.lancamentoProdutos).values({ lancamentoId: row.id, produtoId: p.id }).onConflictDoNothing();
    }
    return row;
  });
}

export async function fecharMes(lojaId: string, mes: string) {
  await db.insert(schema.mesesFechados).values({ lojaId, mes }).onConflictDoNothing();
}

export async function reabrirMes(lojaId: string, mes: string) {
  await db
    .delete(schema.mesesFechados)
    .where(and(eq(schema.mesesFechados.lojaId, lojaId), eq(schema.mesesFechados.mes, mes)));
}

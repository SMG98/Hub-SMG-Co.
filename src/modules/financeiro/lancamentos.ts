import { and, eq } from "drizzle-orm";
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

export async function fecharMes(lojaId: string, mes: string) {
  await db.insert(schema.mesesFechados).values({ lojaId, mes }).onConflictDoNothing();
}

export async function reabrirMes(lojaId: string, mes: string) {
  await db
    .delete(schema.mesesFechados)
    .where(and(eq(schema.mesesFechados.lojaId, lojaId), eq(schema.mesesFechados.mes, mes)));
}

import "server-only";
import { and, asc, eq, isNull, isNotNull, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";

const L = schema.lancamentos;
const R = schema.recorrencias;
const { categorias, contas, meiosPagamento } = schema;

/** Mês de hoje (AAAA-MM) no horário de Brasília. */
export const mesDeHoje = () => hojeBR().slice(0, 7);
/** Hoje (AAAA-MM-DD) no horário de Brasília. */
export const hojeBR = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });

function somaMes(mes: string, n: number) {
  const [a, m] = mes.split("-").map(Number);
  const t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

/** Meses de `de` até `ate` (inclusive), em ordem. */
function mesesEntre(de: string, ate: string) {
  const r: string[] = [];
  for (let m = de; m <= ate && r.length < 120; m = somaMes(m, 1)) r.push(m);
  return r;
}

/** Data do vencimento no mês (dia 31 em fevereiro vira o último dia). */
export function vencimentoNoMes(mes: string, dia: number | null) {
  const [a, m] = mes.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return `${mes}-${String(Math.min(Math.max(dia ?? 1, 1), ultimo)).padStart(2, "0")}`;
}

/** "Up Seller", "UP SELLER" e "up seller (nov)" contam como o mesmo nome. */
const normal = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export type SituacaoMes = "pago" | "pendente" | "falta" | "futuro";

/**
 * Despesas recorrentes da loja com o histórico mês a mês.
 * Um mês conta como pago quando tem lançamento ligado ao cadastro; lançamentos digitados
 * à mão com o mesmo nome (sem o vínculo) também entram, para nada ficar de fora.
 */
export async function painelRecorrencias(lojaId: string) {
  const hoje = mesDeHoje();
  const [recs, lancs] = await Promise.all([
    db.select({
      id: R.id, descricao: R.descricao, tipo: R.tipo, valor: R.valor, dia: R.diaVencimento,
      inicio: R.inicio, fim: R.fim, parcelas: R.parcelas, ativa: R.ativa,
      categoria: categorias.nome, conta: contas.nome, meio: meiosPagamento.nome,
    }).from(R)
      .leftJoin(categorias, eq(R.categoriaId, categorias.id))
      .leftJoin(contas, eq(R.contaId, contas.id))
      .leftJoin(meiosPagamento, eq(R.meioId, meiosPagamento.id))
      .where(eq(R.lojaId, lojaId)).orderBy(asc(R.descricao)),
    db.select({
      id: L.id, data: sql<string>`${L.data}::text`, valor: L.valor, descricao: L.descricao, status: L.status,
      recorrenciaId: L.recorrenciaId, recorrenciaMes: L.recorrenciaMes,
    }).from(L)
      .where(and(eq(L.lojaId, lojaId), eq(L.tipo, "saida"),
        or(isNotNull(L.recorrenciaId), and(isNull(L.recorrenciaId), isNotNull(L.descricao)))))
      .orderBy(asc(L.data)),
  ]);

  const itens = recs.map((r) => {
    const nome = normal(r.descricao);
    const inicio = r.inicio ?? hoje;
    const pagamentos = lancs
      .filter((l) => l.recorrenciaId === r.id
        || (!l.recorrenciaId && l.data.slice(0, 7) >= inicio && normal(l.descricao ?? "").startsWith(nome)))
      .map((l) => ({
        id: l.id, data: l.data, valor: Number(l.valor), descricao: l.descricao, status: l.status,
        mes: l.recorrenciaMes ?? l.data.slice(0, 7), ligado: l.recorrenciaId === r.id,
      }));

    const ultimoPago = pagamentos.at(-1)?.mes;
    // Parcelamento mostra até a última parcela; recorrente, até o mês de hoje.
    const fim = r.fim ?? (r.parcelas ? somaMes(inicio, r.parcelas - 1) : null);
    const ate = [hoje, ultimoPago ?? hoje, r.tipo === "parcelamento" && fim ? fim : hoje].sort().at(-1)!;
    const encerrada = !r.ativa || (fim !== null && fim < hoje);
    const meses = mesesEntre(inicio, fim && encerrada ? fim : ate).map((mes) => {
      const doMes = pagamentos.filter((p) => p.mes === mes);
      const situacao: SituacaoMes = doMes.length
        ? (doMes.every((p) => p.status === "pago") ? "pago" : "pendente")
        : mes > hoje ? "futuro" : "falta";
      return { mes, situacao, valor: doMes.reduce((s, p) => s + p.valor, 0) };
    });

    const pagos = pagamentos.filter((p) => p.status === "pago");
    const parcelaAtual = r.tipo === "parcelamento" ? meses.filter((m) => m.situacao === "pago" || m.situacao === "pendente").length : null;
    const doMesAtual = meses.find((m) => m.mes === hoje);
    return {
      ...r,
      valor: Number(r.valor),
      fim,
      encerrada,
      pagamentos: pagamentos.toReversed(),
      meses,
      totalPago: pagos.reduce((s, p) => s + p.valor, 0),
      qtdPagos: pagos.length,
      parcelaAtual,
      /** Situação no mês de hoje (nulo se ela não vale neste mês). */
      situacaoHoje: !encerrada && doMesAtual ? doMesAtual.situacao : null,
      vencimentoHoje: vencimentoNoMes(hoje, r.dia),
      /** Faltam lançar meses anteriores a este? */
      atrasados: meses.filter((m) => m.situacao === "falta" && m.mes < hoje).map((m) => m.mes),
    };
  });

  const ativas = itens.filter((r) => !r.encerrada);
  return {
    hoje,
    itens: [...ativas, ...itens.filter((r) => r.encerrada)],
    custoMensal: ativas.reduce((s, r) => s + r.valor, 0),
    qtdAtivas: ativas.length,
    totalPago: itens.reduce((s, r) => s + r.totalPago, 0),
    qtdPagos: itens.reduce((s, r) => s + r.qtdPagos, 0),
    lancadasNoMes: ativas.filter((r) => r.situacaoHoje === "pago" || r.situacaoHoje === "pendente").length,
    faltaNoMes: ativas.filter((r) => r.situacaoHoje === "falta").reduce((s, r) => s + r.valor, 0),
  };
}

export type PainelRecorrencias = Awaited<ReturnType<typeof painelRecorrencias>>;
export type Recorrencia = PainelRecorrencias["itens"][number];

/** Dados para lançar o mês de hoje de uma recorrência (descrição já com "5/10" se for parcelamento). */
export async function dadosParaLancar(lojaId: string, recorrenciaId: string) {
  const painel = await painelRecorrencias(lojaId);
  const r = painel.itens.find((x) => x.id === recorrenciaId);
  if (!r) return null;
  const [cad] = await db.select().from(R).where(and(eq(R.id, recorrenciaId), eq(R.lojaId, lojaId)));
  if (!cad) return null;
  return { r, cad, mes: painel.hoje };
}

/** Último mês de um parcelamento que começa em `inicio` e tem `parcelas` parcelas. */
export const ultimoMesParcela = (inicio: string, parcelas: number) => somaMes(inicio, parcelas - 1);

/** Cadastra uma despesa recorrente (todo mês) ou um parcelamento. */
export async function criarRecorrencia(dados: typeof R.$inferInsert) {
  const [row] = await db.insert(R).values(dados).returning();
  return row;
}

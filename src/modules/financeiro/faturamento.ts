import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";

/**
 * Faturamento da loja somando todos os canais de venda.
 *
 * Cada canal entra de um de dois jeitos:
 * - **Ao vivo**: o canal tem integração (hoje, Mercado Livre e Shopee) e o HUB lê as vendas direto dele.
 *   Nos meses que a integração cobre, o valor vendido no canal substitui as entradas lançadas
 *   para ele (o saque do Mercado Pago, por exemplo), para não contar a mesma venda duas vezes.
 * - **Pelos lançamentos**: canais sem integração, e os meses que a integração não cobre,
 *   continuam vindo das entradas lançadas no HUB.
 *
 * Para ligar um canal novo (TikTok, Shein...), basta escrever uma `FonteAoVivo`
 * para ele e colocá-la em `FONTES`. O nome do canal tem que bater com o do cadastro de canais.
 */

/** Vendas de um mês vindas direto do canal. */
export type MesAoVivo = {
  /** Valor vendido (pedidos válidos, sem cancelados). */
  bruto: number;
  pedidos: number;
  /** O que o canal desconta antes de repassar (tarifa de venda e frete). */
  descontos: number;
};

type FonteAoVivo = {
  /** Nome do canal como está em Cadastros › Canais. */
  canal: string;
  /** Tela do canal no HUB. */
  pagina: string;
  /** Meses (AAAA-MM) que a integração cobre por inteiro, com as vendas de cada um. */
  meses: (lojaId: string) => Promise<Map<string, MesAoVivo>>;
};

/** Mês (AAAA-MM) de uma data no horário de Brasília. */
const mesDe = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }).slice(0, 7);

/**
 * A carga inicial lê as vendas em ordem de data a partir de `buscarDesde`. Enquanto ela não termina,
 * só os meses antes do ponto em que parou estão completos.
 */
function mesesCompletos(c: { buscarDesde: Date; cargaCursor: Date | null; cargaConcluida: boolean }) {
  const primeiro = mesDe(c.buscarDesde);
  const limite = c.cargaConcluida ? null : c.cargaCursor ? mesDe(c.cargaCursor) : primeiro;
  return (mes: string) => mes >= primeiro && (limite === null || mes < limite);
}

// -------------------------------------------------------- Mercado Livre ---

const mercadoLivre: FonteAoVivo = {
  canal: "Mercado Livre",
  pagina: "/mercado-livre",
  async meses(lojaId) {
    const C = schema.mlContas, P = schema.pedidosMl;
    const [conta] = await db.select({ buscarDesde: C.buscarDesde, cargaCursor: C.cargaCursor, cargaConcluida: C.cargaConcluida })
      .from(C).where(eq(C.lojaId, lojaId));
    if (!conta) return new Map();

    const mesSP = sql<string>`to_char(${P.criadoMl} at time zone 'America/Sao_Paulo', 'YYYY-MM')`;
    const valida = sql`${P.status} not in ('cancelled', 'invalid')`;
    const rows = await db.select({
      mes: mesSP,
      bruto: sql<string>`coalesce(sum(${P.total}) filter (where ${valida}),0)`,
      pedidos: sql<number>`count(*) filter (where ${valida})::int`,
      descontos: sql<string>`coalesce(sum(${P.tarifa} + coalesce(${P.frete},0)) filter (where ${valida}),0)`,
    }).from(P).where(eq(P.lojaId, lojaId)).groupBy(mesSP);

    const cobre = mesesCompletos(conta);
    return new Map(rows.filter((r) => cobre(r.mes)).map((r) => [r.mes, {
      bruto: Number(r.bruto), pedidos: Number(r.pedidos), descontos: Number(r.descontos),
    }]));
  },
};

// ---------------------------------------------------------------- Shopee ---

const shopee: FonteAoVivo = {
  canal: "Shopee",
  pagina: "/shopee",
  async meses(lojaId) {
    const C = schema.shopeeContas, P = schema.pedidosShopee;
    const [conta] = await db.select({ buscarDesde: C.buscarDesde, cargaCursor: C.cargaCursor, cargaConcluida: C.cargaConcluida })
      .from(C).where(eq(C.lojaId, lojaId));
    if (!conta) return new Map();

    const mesSP = sql<string>`to_char(${P.criadoShopee} at time zone 'America/Sao_Paulo', 'YYYY-MM')`;
    const valida = sql`${P.status} not in ('UNPAID', 'CANCELLED')`;
    const rows = await db.select({
      mes: mesSP,
      bruto: sql<string>`coalesce(sum(${P.total}) filter (where ${valida}),0)`,
      pedidos: sql<number>`count(*) filter (where ${valida})::int`,
      // O que a Shopee segura (comissão, taxas, frete, cupons da loja) = vendido − repasse.
      // Pedidos com o repasse ainda não lido entram sem desconto até a próxima leitura.
      descontos: sql<string>`coalesce(sum(${P.total} - ${P.repasse}) filter (where ${valida} and ${P.repasse} is not null),0)`,
    }).from(P).where(eq(P.lojaId, lojaId)).groupBy(mesSP);

    const cobre = mesesCompletos(conta);
    return new Map(rows.filter((r) => cobre(r.mes)).map((r) => [r.mes, {
      bruto: Number(r.bruto), pedidos: Number(r.pedidos), descontos: Number(r.descontos),
    }]));
  },
};

/** Canais com integração. Novos canais entram aqui. */
const FONTES: FonteAoVivo[] = [mercadoLivre, shopee];

// ------------------------------------------------------------- Soma ---

export type CanalNoMes = {
  /** Id do canal no cadastro (para o link dos lançamentos), quando existir. */
  id: string | null;
  nome: string;
  total: number;
  /** Lançamentos (canal manual) ou pedidos (canal ao vivo). */
  qtd: number;
  aoVivo: boolean;
  /** Tela do canal ao vivo no HUB. */
  pagina?: string;
};

export type FaturamentoDoMes = {
  mes: string;
  /** Soma de todos os canais. */
  total: number;
  /** Descontado pelos canais ao vivo antes do repasse (tarifas, frete e taxas do ML e da Shopee). */
  descontos: number;
  canais: CanalNoMes[];
};

const chave = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();

/** Faturamento de cada mês, somando todos os canais, do mais antigo ao mais recente. */
export async function faturamentoPorMes(lojaId: string): Promise<FaturamentoDoMes[]> {
  const L = schema.lancamentos, K = schema.canais;
  const mesL = sql<string>`to_char(${L.data}, 'YYYY-MM')`;
  const [lancados, cadastro, aoVivo] = await Promise.all([
    db.select({ mes: mesL, canalId: K.id, canal: K.nome, total: sql<string>`sum(${L.valor})`, qtd: sql<number>`count(*)::int` })
      .from(L).leftJoin(K, eq(L.canalId, K.id))
      .where(and(eq(L.lojaId, lojaId), eq(L.tipo, "entrada"), eq(L.naoFaturamento, false)))
      .groupBy(mesL, K.id, K.nome),
    db.select({ id: K.id, nome: K.nome }).from(K)
      .where(sql`${K.lojaId} is null or ${K.lojaId} = ${lojaId}`),
    Promise.all(FONTES.map(async (f) => ({ fonte: f, meses: await f.meses(lojaId) }))),
  ]);

  const idDoCanal = new Map(cadastro.map((c) => [chave(c.nome), c.id]));
  const porMes = new Map<string, FaturamentoDoMes>();
  const doMes = (mes: string) => {
    let m = porMes.get(mes);
    if (!m) porMes.set(mes, (m = { mes, total: 0, descontos: 0, canais: [] }));
    return m;
  };

  for (const r of lancados) {
    const nome = r.canal ?? "Sem canal";
    // Mês coberto pela integração: as entradas lançadas para o canal são o repasse dessas mesmas vendas.
    if (aoVivo.some((a) => chave(a.fonte.canal) === chave(nome) && a.meses.has(r.mes))) continue;
    doMes(r.mes).canais.push({ id: r.canalId, nome, total: Number(r.total), qtd: Number(r.qtd), aoVivo: false });
  }
  for (const { fonte, meses } of aoVivo) {
    for (const [mes, v] of meses) {
      if (v.bruto <= 0) continue;
      const m = doMes(mes);
      m.canais.push({ id: idDoCanal.get(chave(fonte.canal)) ?? null, nome: fonte.canal, total: v.bruto, qtd: v.pedidos, aoVivo: true, pagina: fonte.pagina });
      m.descontos += v.descontos;
    }
  }

  return [...porMes.values()]
    .map((m) => ({
      ...m,
      canais: m.canais.sort((a, b) => b.total - a.total),
      total: m.canais.reduce((s, c) => s + c.total, 0),
    }))
    .sort((a, b) => a.mes.localeCompare(b.mes));
}

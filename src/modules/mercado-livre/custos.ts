import "server-only";
import { and, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { ErroMl, getMl } from "./conta";

/**
 * Despesas do Mercado Livre além das que vêm em cada pedido (tarifa de venda e frete):
 *
 * - Publicidade (Product Ads): custo por dia, direto da API de anúncios. Ela só guarda
 *   os últimos 90 dias; meses mais antigos usam a linha de publicidade da fatura.
 * - Fatura mensal do ML e do Mercado Pago: cada cobrança e bônus como aparecem no resumo
 *   (armazenamento Full, antecipação, etc.). Tarifas de venda, frete e Ads da fatura não
 *   são somadas de novo, porque já vêm dos pedidos e dos anúncios.
 *
 * Lido a cada 10 minutos, junto da sincronização dos pedidos.
 */

const INTERVALO_MS = 10 * 60_000;
const ADS_DIAS = 90;

const dataISO = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

function mensagem(e: unknown, permissao: string) {
  if (e instanceof ErroMl && (e.status === 401 || e.status === 403)) {
    return `O aplicativo do HUB não tem a permissão de ${permissao}. No DevCenter do Mercado Livre, edite o aplicativo, marque ${permissao} em Permissões, salve e clique em Reconectar aqui.`;
  }
  return e instanceof Error ? e.message : String(e);
}

// ------------------------------------------------------------------ Ads ---

type Anunciantes = { advertisers?: { advertiser_id: number; site_id: string }[] };
type LinhaAds = { date?: string; cost?: number; total_amount?: number; clicks?: number; prints?: number };
type BuscaAds = { paging?: { total: number; offset: number; limit: number }; results?: LinhaAds[] };

async function lerAds(lojaId: string, advertiserId: string | null, primeira: boolean) {
  let id = advertiserId;
  if (id === null) {
    try {
      const r = await getMl<Anunciantes>(lojaId, "/advertising/advertisers?product_id=PADS", 2, { "api-version": "1" });
      const a = r.advertisers?.find((x) => x.site_id === "MLB") ?? r.advertisers?.[0];
      id = a ? String(a.advertiser_id) : "";
    } catch (e) {
      // Conta que nunca anunciou: o ML responde 404.
      if (e instanceof ErroMl && e.status === 404) id = "";
      else throw e;
    }
    await db.update(schema.mlContas).set({ advertiserId: id }).where(eq(schema.mlContas.lojaId, lojaId));
  }
  if (!id) return;

  // Primeira vez: 90 dias. Depois: últimos 4 dias (o ML ajusta o custo de ontem durante o dia).
  const ate = new Date();
  const de = new Date(ate.getTime() - (primeira ? ADS_DIAS - 1 : 3) * 86_400_000);
  const porDia = new Map<string, { custo: number; receita: number; cliques: number; impressoes: number }>();
  const limite = 100;
  for (let offset = 0; offset < 5000; offset += limite) {
    const b = await getMl<BuscaAds>(lojaId,
      `/advertising/MLB/advertisers/${id}/product_ads/campaigns/search?limit=${limite}&offset=${offset}` +
      `&date_from=${dataISO(de)}&date_to=${dataISO(ate)}&metrics=cost,total_amount,clicks,prints&aggregation_type=DAILY`,
      2, { "api-version": "2" });
    for (const l of b.results ?? []) {
      if (!l.date) continue;
      const dia = l.date.slice(0, 10);
      const t = porDia.get(dia) ?? { custo: 0, receita: 0, cliques: 0, impressoes: 0 };
      t.custo += l.cost ?? 0; t.receita += l.total_amount ?? 0;
      t.cliques += l.clicks ?? 0; t.impressoes += l.prints ?? 0;
      porDia.set(dia, t);
    }
    const total = b.paging?.total ?? 0;
    if (!b.results?.length || offset + limite >= total) break;
  }

  const A = schema.mlAdsDia;
  await db.transaction(async (tx) => {
    // Reescreve a janela lida (dia sem linha = sem gasto).
    await tx.delete(A).where(and(eq(A.lojaId, lojaId), gte(A.dia, dataISO(de))));
    if (porDia.size) {
      await tx.insert(A).values([...porDia].map(([dia, t]) => ({
        lojaId, dia, custo: t.custo.toFixed(2), receita: t.receita.toFixed(2), cliques: t.cliques, impressoes: t.impressoes,
      })));
    }
  });
}

// ------------------------------------------------------------- Fatura ---

type Periodo = { key: string; period?: { date_from?: string; date_to?: string }; period_status?: string };
type Periodos = { results?: Periodo[] };
type Resumo = { summary?: { charges?: { label: string; amount: number }[]; bonuses?: { label: string; amount: number }[] } };

/** Consultas de fatura por rodada: o ML libera 5 por minuto; deixamos 1 de folga. */
const FATURA_POR_RODADA = 4;

/** Mês da fatura desde `desde` (AAAA-MM) até hoje: "AAAA-MM-01". */
function chavesDesde(desde: string) {
  const fim = dataISO(new Date()).slice(0, 7);
  const out: string[] = [];
  for (let [a, m] = desde.split("-").map(Number); `${a}-${String(m).padStart(2, "0")}` <= fim; m === 12 ? (a++, m = 1) : m++) {
    out.push(`${a}-${String(m).padStart(2, "0")}-01`);
  }
  return out;
}

/**
 * Lê a fatura aos poucos, no máximo 4 consultas por rodada. Fatura fechada já lida
 * não é consultada de novo; a aberta é relida. Devolve as lidas e quantas ainda faltam.
 */
async function lerFatura(lojaId: string, desde: string, lidas: Record<string, string>) {
  let orcamento = FATURA_POR_RODADA;
  const lidasNovas = { ...lidas };
  // Situação de cada mês: a lista de períodos custa 1 consulta, só quando há mês sem situação conhecida
  // ou a cada rodada para saber se a aberta fechou.
  const chaves = chavesDesde(desde);
  const lista = await getMl<Periodos>(lojaId,
    `/billing/integration/monthly/periods?group=ML&document_type=BILL&offset=0&limit=12`, 1);
  orcamento--;
  const periodos = new Map((lista.results ?? []).map((p) => [p.key, p]));

  // Fila: meses nunca lidos (do mais recente ao mais antigo), depois os que estavam abertos.
  const fila: { key: string; grupo: "ML" | "MP" }[] = [];
  for (const key of [...chaves].reverse()) {
    for (const grupo of ["ML", "MP"] as const) {
      const ja = lidasNovas[`${key}|${grupo}`];
      if (!ja) fila.push({ key, grupo });
    }
  }
  for (const key of [...chaves].reverse()) {
    for (const grupo of ["ML", "MP"] as const) {
      if (lidasNovas[`${key}|${grupo}`] === "OPEN") fila.push({ key, grupo });
    }
  }

  const C = schema.mlCobrancas;
  for (const { key, grupo } of fila) {
    if (orcamento <= 0) break;
    const p = periodos.get(key);
    const mes = key.slice(0, 7);
    if (!p) {
      // O ML não tem fatura para esse mês (ainda): marca para não gastar consulta.
      lidasNovas[`${key}|${grupo}`] = key.slice(0, 7) === dataISO(new Date()).slice(0, 7) ? "OPEN" : "VAZIA";
      continue;
    }
    let r: Resumo | null = null;
    orcamento--;
    try {
      r = await getMl<Resumo>(lojaId, `/billing/integration/periods/key/${key}/summary?group=${grupo}&document_type=BILL`, 1);
    } catch (e) {
      // Sem fatura do Mercado Pago no mês: segue.
      if (!(e instanceof ErroMl && e.status === 404)) {
        // 429: o limite do minuto acabou; continua na próxima rodada, sem erro.
        if (e instanceof ErroMl && e.status === 429) break;
        throw e;
      }
    }
    const linhas = new Map<string, { tipo: string; rotulo: string; valor: number }>();
    const juntar = (tipo: string, itens?: { label: string; amount: number }[]) => {
      for (const i of itens ?? []) {
        if (!i.label || !i.amount) continue;
        const k = `${tipo}|${i.label}`;
        const l = linhas.get(k) ?? { tipo, rotulo: i.label, valor: 0 };
        l.valor += Math.abs(i.amount);
        linhas.set(k, l);
      }
    };
    juntar("cobranca", r?.summary?.charges);
    juntar("bonus", r?.summary?.bonuses);
    await db.transaction(async (tx) => {
      await tx.delete(C).where(and(eq(C.lojaId, lojaId), eq(C.mes, mes), eq(C.grupo, grupo)));
      if (linhas.size) {
        await tx.insert(C).values([...linhas.values()].map((l) => ({
          lojaId, mes, grupo, tipo: l.tipo, rotulo: l.rotulo, valor: l.valor.toFixed(2),
          periodoDe: p.period?.date_from?.slice(0, 10) ?? null, periodoAte: p.period?.date_to?.slice(0, 10) ?? null,
          situacao: p.period_status ?? null,
        })));
      }
    });
    lidasNovas[`${key}|${grupo}`] = p.period_status === "CLOSED" ? "CLOSED" : "OPEN";
  }

  const pendentes = chaves.reduce((n, key) =>
    n + (["ML", "MP"] as const).filter((g) => !lidasNovas[`${key}|${g}`]).length, 0);
  return { lidas: lidasNovas, pendentes };
}

// ------------------------------------------------------------ Rodada ---

/**
 * Ads: a cada 10 minutos. Fatura: a cada 10 minutos depois de completa; enquanto falta
 * mês, a cada 70 segundos (o limite do ML é por minuto). Devolve true se leu algo.
 */
export async function sincronizarCustos(lojaId: string) {
  const M = schema.mlContas;
  const [c] = await db.select({
    custosSync: M.custosSync, advertiserId: M.advertiserId, buscarDesde: M.buscarDesde,
    faturaLidas: M.faturaLidas, faturaProxima: M.faturaProxima,
    adsErro: M.adsErro, faturamentoErro: M.faturamentoErro,
  }).from(M).where(eq(M.lojaId, lojaId));
  if (!c) return false;
  const agora = Date.now();
  const vezAds = !c.custosSync || agora - c.custosSync.getTime() >= INTERVALO_MS;
  const vezFatura = !c.faturaProxima || c.faturaProxima.getTime() <= agora;
  if (!vezAds && !vezFatura) return false;
  // Marca antes de ler, para abas abertas ao mesmo tempo não repetirem a leitura.
  await db.update(M).set({
    ...(vezAds ? { custosSync: new Date() } : {}),
    ...(vezFatura ? { faturaProxima: new Date(agora + INTERVALO_MS) } : {}),
  }).where(eq(M.lojaId, lojaId));

  const mudar: Partial<typeof M.$inferInsert> = {};
  if (vezAds) {
    const [{ ads }] = await db.select({ ads: sql<number>`count(*)::int` }).from(schema.mlAdsDia)
      .where(eq(schema.mlAdsDia.lojaId, lojaId));
    try { await lerAds(lojaId, c.advertiserId, ads === 0); mudar.adsErro = null; }
    catch (e) { mudar.adsErro = mensagem(e, "Publicidade"); }
  }
  if (vezFatura) {
    try {
      const r = await lerFatura(lojaId, dataISO(c.buscarDesde).slice(0, 7), c.faturaLidas ?? {});
      Object.assign(mudar, {
        faturaLidas: r.lidas, faturaPendentes: r.pendentes, faturamentoErro: null,
        faturaProxima: new Date(Date.now() + (r.pendentes ? 70_000 : INTERVALO_MS)),
      });
    } catch (e) {
      // Limite do minuto (na lista de períodos): só tenta de novo daqui a pouco.
      if (e instanceof ErroMl && e.status === 429) mudar.faturaProxima = new Date(Date.now() + 70_000);
      else mudar.faturamentoErro = mensagem(e, "Faturamento");
    }
  }
  await db.update(M).set(mudar).where(eq(M.lojaId, lojaId));
  return true;
}

// ----------------------------------------------------------- Consulta ---

const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export type ClasseCobranca = "ads" | "tarifa" | "frete" | "outra";

/** Separa o que já vem dos pedidos/anúncios do que só aparece na fatura. */
export function classificar(rotulo: string): ClasseCobranca {
  const t = semAcento(rotulo);
  if (/publicidad|product ads|mercado ads|anuncios? patrocinad|campanha/.test(t)) return "ads";
  if (/full|armazen|estoque|fulfillment|retirada|coleta/.test(t)) return "outra";
  if (/tarifas? de venda|cargos? por venta|comiss|custo de venda|tarifa por venda/.test(t)) return "tarifa";
  if (/envio|frete|mercado envios|flex|correio|logistic/.test(t)) return "frete";
  return "outra";
}

/** Despesas do mês (AAAA-MM) além das que vêm nos pedidos. */
export async function custosMes(lojaId: string, mes: string) {
  const A = schema.mlAdsDia, C = schema.mlCobrancas;
  const [ads] = await db.select({
    custo: sql<string>`coalesce(sum(${A.custo}),0)`, receita: sql<string>`coalesce(sum(${A.receita}),0)`,
    cliques: sql<number>`coalesce(sum(${A.cliques}),0)::int`, dias: sql<number>`count(*)::int`,
  }).from(A).where(and(eq(A.lojaId, lojaId), sql`to_char(${A.dia}, 'YYYY-MM') = ${mes}`));

  const linhas = (await db.select({
    grupo: C.grupo, tipo: C.tipo, rotulo: C.rotulo, valor: C.valor, situacao: C.situacao, periodoDe: C.periodoDe, periodoAte: C.periodoAte,
  }).from(C).where(and(eq(C.lojaId, lojaId), eq(C.mes, mes)))).map((l) => ({
    ...l, valor: Number(l.valor), classe: classificar(l.rotulo),
  }));
  const sinal = (l: { tipo: string; valor: number }) => (l.tipo === "bonus" ? -l.valor : l.valor);
  const daFatura = (classe: ClasseCobranca) => linhas.filter((l) => l.classe === classe).reduce((s, l) => s + sinal(l), 0);

  const adsApi = Number(ads.custo);
  const temAdsApi = ads.dias > 0;
  const adsFatura = daFatura("ads");
  return {
    ads: {
      custo: temAdsApi ? adsApi : Math.max(0, adsFatura),
      fonte: temAdsApi ? ("anuncios" as const) : linhas.length ? ("fatura" as const) : null,
      receita: Number(ads.receita), cliques: ads.cliques,
    },
    outras: daFatura("outra"),
    fatura: linhas.sort((a, b) => b.valor - a.valor),
    faturaAberta: linhas.some((l) => l.situacao === "OPEN"),
    periodo: linhas[0] ? { de: linhas[0].periodoDe, ate: linhas[0].periodoAte } : null,
  };
}

/** Custo de Ads por dia do mês (para o gráfico). */
export async function adsPorDia(lojaId: string, mes: string) {
  const A = schema.mlAdsDia;
  const rows = await db.select({ dia: sql<string>`to_char(${A.dia}, 'YYYY-MM-DD')`, custo: A.custo })
    .from(A).where(and(eq(A.lojaId, lojaId), sql`to_char(${A.dia}, 'YYYY-MM') = ${mes}`));
  return new Map(rows.map((r) => [r.dia, Number(r.custo)]));
}

export async function situacaoCustos(lojaId: string) {
  const M = schema.mlContas;
  const [c] = await db.select({ custosSync: M.custosSync, advertiserId: M.advertiserId, adsErro: M.adsErro, faturamentoErro: M.faturamentoErro, faturaPendentes: M.faturaPendentes })
    .from(M).where(eq(M.lojaId, lojaId));
  return c ?? null;
}

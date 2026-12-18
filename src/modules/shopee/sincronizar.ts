import "server-only";
import { and, eq, inArray, isNull, lt, notInArray, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { ItemPedidoShopee } from "@/db/schema";
import { ErroShopee, getShopee } from "./conta";

/**
 * Copia os pedidos da Shopee para o banco do HUB.
 *
 * - Carga inicial: lê as vendas desde `buscarDesde`, em janelas de alguns dias (a Shopee aceita
 *   no máximo 15 dias por busca). Cada chamada anda um pedaço e devolve `pendente: true` até terminar.
 * - Depois: a cada chamada pega só o que mudou desde a última (vendas novas, cancelamentos,
 *   devoluções). A tela chama isso a cada 30 segundos.
 * - Repasse: para cada pedido, lê quanto a Shopee repassa e quanto cobrou (comissão, taxas, frete).
 *   Enquanto o pedido não é concluído, relê a cada 6 horas.
 * - Ads: custo diário dos anúncios, a cada 10 minutos.
 */

const DIA = 86_400_000;
const JANELA_CARGA = 5 * DIA;
const JANELA_MAX = 15 * DIA;
const PEDIDOS_POR_LOTE = 300;
const REPASSES_POR_RODADA = 120;
/** Status de pedido que ainda não é venda (sem pagamento) ou deixou de ser. */
export const INVALIDOS = ["UNPAID", "CANCELLED"];

type Lista = { more: boolean; next_cursor: string; order_list: { order_sn: string }[] };
type Detalhe = {
  order_list: {
    order_sn: string; order_status: string; create_time: number; update_time: number;
    total_amount?: number; buyer_username?: string;
    item_list?: {
      item_id: number; item_name: string; item_sku?: string; model_name?: string; model_sku?: string;
      model_quantity_purchased: number; model_discounted_price?: number; model_original_price?: number;
    }[];
  }[];
};
type Repasse = {
  order_income?: {
    escrow_amount?: number; commission_fee?: number; service_fee?: number;
    seller_transaction_fee?: number; order_ams_commission_fee?: number;
  };
};

export type ResultadoSync = { novos: number; atualizados: number; pendente: boolean; lidos: number; erro?: string; custos?: boolean };

const seg = (d: Date) => Math.floor(d.getTime() / 1000);

/** Números da Shopee às vezes chegam como texto. */
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** Todos os order_sn de uma janela (criados ou alterados nela). */
async function listar(lojaId: string, campo: "create_time" | "update_time", de: Date, ate: Date) {
  const sns: string[] = [];
  let cursor = "";
  for (let pag = 0; pag < 60; pag++) {
    const r = await getShopee<Lista>(lojaId, "/api/v2/order/get_order_list", {
      time_range_field: campo, time_from: seg(de), time_to: seg(ate), page_size: 100, cursor,
    });
    sns.push(...(r.order_list ?? []).map((o) => o.order_sn));
    if (!r.more || !r.next_cursor) break;
    cursor = r.next_cursor;
  }
  return sns;
}

function paraLinha(lojaId: string, p: Detalhe["order_list"][number]) {
  const itens: ItemPedidoShopee[] = (p.item_list ?? []).map((i) => ({
    id: String(i.item_id),
    titulo: i.item_name,
    sku: i.model_sku || i.item_sku || null,
    variacao: i.model_name || null,
    qtd: num(i.model_quantity_purchased),
    preco: num(i.model_discounted_price ?? i.model_original_price),
  }));
  return {
    lojaId,
    orderSn: p.order_sn,
    criadoShopee: new Date(p.create_time * 1000),
    atualizadoShopee: new Date(p.update_time * 1000),
    status: p.order_status,
    total: itens.reduce((s, i) => s + i.preco * i.qtd, 0).toFixed(2),
    pagoComprador: p.total_amount === undefined ? null : num(p.total_amount).toFixed(2),
    unidades: itens.reduce((s, i) => s + i.qtd, 0),
    itens,
    comprador: p.buyer_username || null,
  };
}

/** Lê o detalhe dos pedidos (50 por chamada) e grava. */
async function gravar(lojaId: string, sns: string[]) {
  const unicos = [...new Set(sns)];
  let novos = 0, atualizados = 0;
  const P = schema.pedidosShopee;
  for (let i = 0; i < unicos.length; i += 50) {
    const lote = unicos.slice(i, i + 50);
    const d = await getShopee<Detalhe>(lojaId, "/api/v2/order/get_order_detail", {
      order_sn_list: lote.join(","),
      response_optional_fields: "buyer_username,item_list,total_amount",
    });
    const linhas = (d.order_list ?? []).map((p) => paraLinha(lojaId, p));
    if (!linhas.length) continue;
    const ja = await db.select({ sn: P.orderSn }).from(P)
      .where(and(eq(P.lojaId, lojaId), inArray(P.orderSn, linhas.map((l) => l.orderSn))));
    await db.insert(P).values(linhas).onConflictDoUpdate({
      target: [P.lojaId, P.orderSn],
      set: {
        atualizadoShopee: sql`excluded.atualizado_shopee`, status: sql`excluded.status`,
        total: sql`excluded.total`, pagoComprador: sql`excluded.pago_comprador`, unidades: sql`excluded.unidades`,
        itens: sql`excluded.itens`, comprador: sql`excluded.comprador`,
        // Mudou o status (enviado, concluído, devolvido): o repasse pode ter mudado, relê logo.
        repasseFinal: sql`case when ${P.status} = excluded.status then ${P.repasseFinal} else false end`,
        repasseLidoEm: sql`case when ${P.status} = excluded.status then ${P.repasseLidoEm} else null end`,
        atualizadoEm: sql`now()`,
      },
    });
    novos += linhas.length - ja.length;
    atualizados += ja.length;
  }
  return { novos, atualizados, lidos: unicos.length };
}

/** Repasse e tarifas de cada pedido (relidos até o pedido ser concluído). */
async function preencherRepasses(lojaId: string) {
  const P = schema.pedidosShopee;
  const faltam = await db.select({ id: P.id, sn: P.orderSn, status: P.status }).from(P)
    .where(and(
      eq(P.lojaId, lojaId), notInArray(P.status, INVALIDOS), eq(P.repasseFinal, false),
      or(isNull(P.repasseLidoEm), lt(P.repasseLidoEm, sql`now() - interval '6 hours'`)),
    ))
    .orderBy(sql`${P.repasseLidoEm} asc nulls first, ${P.criadoShopee} desc`).limit(REPASSES_POR_RODADA);
  let lidos = 0;
  const fila = [...faltam];
  const trabalhador = async () => {
    for (let p = fila.shift(); p; p = fila.shift()) {
      try {
        const r = await getShopee<Repasse>(lojaId, "/api/v2/payment/get_escrow_detail", { order_sn: p.sn });
        const o = r.order_income;
        if (!o || o.escrow_amount === undefined) {
          await db.update(P).set({ repasseLidoEm: sql`now()` }).where(eq(P.id, p.id));
          continue;
        }
        const tarifa = num(o.commission_fee) + num(o.service_fee) + num(o.seller_transaction_fee) + num(o.order_ams_commission_fee);
        await db.update(P).set({
          repasse: num(o.escrow_amount).toFixed(2), tarifa: tarifa.toFixed(2),
          repasseLidoEm: sql`now()`, repasseFinal: p.status === "COMPLETED",
        }).where(eq(P.id, p.id));
        lidos++;
      } catch (e) {
        // Pedido sem repasse disponível ainda: tenta de novo daqui a 6 horas.
        if (e instanceof ErroShopee && e.status !== 401 && !/Reconectar/.test(e.message)) {
          await db.update(P).set({ repasseLidoEm: sql`now()` }).where(eq(P.id, p.id));
        } else throw e;
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, trabalhador));
  return lidos;
}

// ------------------------------------------------------------------ Ads ---

type AdsDia = { date: string; expense?: number; broad_gmv?: number; clicks?: number; impression?: number };
const ddmmaaaa = (d: Date) => d.toLocaleDateString("en-GB", { timeZone: "America/Sao_Paulo" }).replaceAll("/", "-");

/** Custo de Ads por dia. Primeira vez: até 6 meses para trás; depois, os últimos 30 dias. */
async function sincronizarAds(lojaId: string): Promise<boolean> {
  const C = schema.shopeeContas, A = schema.shopeeAdsDia;
  const [c] = await db.select({ adsSync: C.adsSync, buscarDesde: C.buscarDesde }).from(C).where(eq(C.lojaId, lojaId));
  if (!c || (c.adsSync && Date.now() - c.adsSync.getTime() < 10 * 60_000)) return false;

  const hoje = new Date();
  const inicio = c.adsSync
    ? new Date(hoje.getTime() - 29 * DIA)
    : new Date(Math.max(c.buscarDesde.getTime(), hoje.getTime() - 180 * DIA));
  try {
    for (let ate = hoje; ate >= inicio; ate = new Date(ate.getTime() - 30 * DIA)) {
      const de = new Date(Math.max(inicio.getTime(), ate.getTime() - 29 * DIA));
      const r = await getShopee<AdsDia[] | { list?: AdsDia[] }>(lojaId, "/api/v2/ads/get_all_cpc_ads_daily_performance", {
        start_date: ddmmaaaa(de), end_date: ddmmaaaa(ate),
      });
      const dias = Array.isArray(r) ? r : r.list ?? [];
      const linhas = dias.filter((d) => /^\d{2}-\d{2}-\d{4}$/.test(d.date)).map((d) => ({
        lojaId,
        dia: d.date.split("-").reverse().join("-"),
        custo: num(d.expense).toFixed(2),
        receita: num(d.broad_gmv).toFixed(2),
        cliques: Math.round(num(d.clicks)),
        impressoes: Math.round(num(d.impression)),
      }));
      if (linhas.length) {
        await db.insert(A).values(linhas).onConflictDoUpdate({
          target: [A.lojaId, A.dia],
          set: { custo: sql`excluded.custo`, receita: sql`excluded.receita`, cliques: sql`excluded.cliques`,
            impressoes: sql`excluded.impressoes`, atualizadoEm: sql`now()` },
        });
      }
    }
    await db.update(C).set({ adsSync: hoje, adsErro: null }).where(eq(C.lojaId, lojaId));
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    const erro = /permission|scope|access_denied|no_permission/i.test(m)
      ? "O aplicativo não tem permissão para ler os Ads. No Shopee Open Platform, ligue a permissão de Ads (Marketing) do aplicativo e clique em Reconectar."
      : m;
    // Guarda a hora mesmo com erro, para não insistir a cada 30 segundos.
    await db.update(C).set({ adsSync: hoje, adsErro: erro }).where(eq(C.lojaId, lojaId));
  }
  return true;
}

// --------------------------------------------------------------- Rodada ---

async function executar(lojaId: string): Promise<ResultadoSync> {
  const C = schema.shopeeContas;
  const [conta] = await db.select().from(C).where(eq(C.lojaId, lojaId));
  if (!conta) return { novos: 0, atualizados: 0, pendente: false, lidos: 0, erro: "Shopee não conectada." };
  const inicio = new Date();
  let novos = 0, atualizados = 0, lidos = 0;
  const somar = (r: { novos: number; atualizados: number; lidos: number }) => { novos += r.novos; atualizados += r.atualizados; lidos += r.lidos; };

  try {
    if (!conta.cargaConcluida) {
      // Carga inicial por data de criação, janela por janela.
      let de = conta.cargaCursor ?? conta.buscarDesde;
      while (de < inicio && lidos < PEDIDOS_POR_LOTE) {
        const ate = new Date(Math.min(de.getTime() + JANELA_CARGA, inicio.getTime()));
        somar(await gravar(lojaId, await listar(lojaId, "create_time", de, ate)));
        de = ate;
      }
      const acabou = de >= inicio;
      await db.update(C).set(acabou
        ? { cargaConcluida: true, cargaCursor: null, ultimaSync: conta.criadoEm, ultimoErro: null }
        : { cargaCursor: de, ultimoErro: null },
      ).where(eq(C.lojaId, lojaId));
      if (!acabou) {
        await preencherRepasses(lojaId);
        return { novos, atualizados, lidos, pendente: true };
      }
      // Terminou a carga: segue para pegar o que mudou enquanto ela rodava.
    }

    const [c2] = await db.select({ ultimaSync: C.ultimaSync }).from(C).where(eq(C.lojaId, lojaId));
    // Margem de 10 minutos: a Shopee às vezes registra a alteração com atraso.
    let de = new Date((c2?.ultimaSync ?? conta.buscarDesde).getTime() - 10 * 60_000);
    while (de < inicio) {
      const ate = new Date(Math.min(de.getTime() + JANELA_MAX, inicio.getTime()));
      somar(await gravar(lojaId, await listar(lojaId, "update_time", de, ate)));
      de = ate;
    }
    const repasses = await preencherRepasses(lojaId);
    await db.update(C).set({ ultimaSync: inicio, ultimoErro: null }).where(eq(C.lojaId, lojaId));
    // Ads: a cada 10 minutos. Erro aqui não derruba a leitura das vendas.
    const ads = await sincronizarAds(lojaId).catch(() => false);
    return { novos, atualizados, lidos, pendente: false, custos: ads || repasses > 0 };
  } catch (e) {
    const erro = e instanceof Error ? e.message : String(e);
    await db.update(C).set({ ultimoErro: erro }).where(eq(C.lojaId, lojaId));
    return { novos, atualizados, lidos, pendente: false, erro };
  }
}

// Uma sincronização por loja de cada vez (várias abas abertas não duplicam o trabalho).
const g = globalThis as unknown as { __syncShopee?: Map<string, Promise<ResultadoSync>> };
const emAndamento = (g.__syncShopee ??= new Map());

export function sincronizar(lojaId: string): Promise<ResultadoSync> {
  let p = emAndamento.get(lojaId);
  if (!p) {
    p = executar(lojaId).finally(() => emAndamento.delete(lojaId));
    emAndamento.set(lojaId, p);
  }
  return p;
}

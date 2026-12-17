import "server-only";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { ItemPedidoMl } from "@/db/schema";
import { ErroMl, getMl } from "./conta";
import { sincronizarCustos } from "./custos";

/**
 * Copia os pedidos do Mercado Livre para o banco do HUB.
 *
 * - Carga inicial: lê as vendas desde `buscarDesde`, em lotes (cada chamada anda um pedaço
 *   e devolve `pendente: true` até terminar), para a tela mostrar o progresso.
 * - Depois: a cada chamada pega só o que mudou desde a última (vendas novas, cancelamentos,
 *   devoluções). A tela chama isso a cada 30 segundos.
 */

const POR_PAGINA = 50;
const PAGINAS_POR_LOTE = 4;
const FRETES_POR_LOTE = 240;

type PedidoApi = {
  id: number;
  pack_id: number | null;
  date_created: string;
  date_last_updated: string;
  status: string;
  total_amount: number;
  buyer?: { nickname?: string };
  shipping?: { id?: number | null };
  order_items: {
    item: { id: string; title: string; seller_sku?: string | null; variation_attributes?: { name: string; value_name: string }[] };
    quantity: number;
    unit_price: number;
    sale_fee?: number | null;
  }[];
};
type Busca = { results: PedidoApi[]; paging: { total: number; offset: number; limit: number } };

export type ResultadoSync = { novos: number; atualizados: number; pendente: boolean; lidos: number; erro?: string; custos?: boolean };

/** Formato de data que a busca de pedidos do ML aceita. */
const dataMl = (d: Date) => d.toISOString().replace("Z", "-00:00");

function paraLinha(lojaId: string, p: PedidoApi) {
  const itens: ItemPedidoMl[] = p.order_items.map((i) => ({
    id: i.item.id,
    titulo: i.item.title,
    sku: i.item.seller_sku ?? null,
    variacao: i.item.variation_attributes?.map((v) => v.value_name).filter(Boolean).join(" · ") || null,
    qtd: i.quantity,
    preco: i.unit_price,
    // sale_fee vem por unidade
    tarifa: (i.sale_fee ?? 0) * i.quantity,
  }));
  return {
    lojaId,
    mlOrderId: String(p.id),
    packId: p.pack_id ? String(p.pack_id) : null,
    criadoMl: new Date(p.date_created),
    atualizadoMl: new Date(p.date_last_updated),
    status: p.status,
    total: p.total_amount.toFixed(2),
    tarifa: itens.reduce((s, i) => s + i.tarifa, 0).toFixed(2),
    unidades: itens.reduce((s, i) => s + i.qtd, 0),
    itens,
    comprador: p.buyer?.nickname ?? null,
    envioId: p.shipping?.id ? String(p.shipping.id) : null,
  };
}

async function gravar(lojaId: string, pedidos: PedidoApi[]) {
  if (!pedidos.length) return { novos: 0, atualizados: 0 };
  const linhas = pedidos.map((p) => paraLinha(lojaId, p));
  const ids = linhas.map((l) => l.mlOrderId);
  const ja = await db.select({ id: schema.pedidosMl.mlOrderId }).from(schema.pedidosMl)
    .where(and(eq(schema.pedidosMl.lojaId, lojaId), inArray(schema.pedidosMl.mlOrderId, ids)));
  const P = schema.pedidosMl;
  await db.insert(P).values(linhas).onConflictDoUpdate({
    target: [P.lojaId, P.mlOrderId],
    set: {
      packId: sql`excluded.pack_id`, atualizadoMl: sql`excluded.atualizado_ml`, status: sql`excluded.status`,
      total: sql`excluded.total`, tarifa: sql`excluded.tarifa`, unidades: sql`excluded.unidades`,
      itens: sql`excluded.itens`, comprador: sql`excluded.comprador`, envioId: sql`excluded.envio_id`,
      atualizadoEm: sql`now()`,
    },
  });
  return { novos: linhas.length - ja.length, atualizados: ja.length };
}

/** Custo de frete pago pelo vendedor, para os pedidos que ainda não têm. */
async function preencherFretes(lojaId: string, sellerId: string) {
  const P = schema.pedidosMl;
  const faltam = await db.select({ id: P.id, envioId: P.envioId }).from(P)
    .where(and(eq(P.lojaId, lojaId), isNull(P.frete), sql`${P.envioId} is not null`, eq(P.status, "paid")))
    .orderBy(sql`${P.criadoMl} desc`).limit(FRETES_POR_LOTE);
  const fila = [...faltam];
  const trabalhador = async () => {
    for (let p = fila.shift(); p; p = fila.shift()) {
      try {
        const c = await getMl<{ senders?: { user_id: number; cost: number }[] }>(lojaId, `/shipments/${p.envioId}/costs`);
        const custo = c.senders?.find((s) => String(s.user_id) === sellerId)?.cost ?? c.senders?.[0]?.cost ?? 0;
        await db.update(P).set({ frete: custo.toFixed(2) }).where(eq(P.id, p.id));
      } catch (e) {
        // Envio sem custo disponível (ex.: a combinar): grava 0 para não tentar sempre.
        if (e instanceof ErroMl && (e.status === 404 || e.status === 403)) {
          await db.update(P).set({ frete: "0" }).where(eq(P.id, p.id));
        }
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, trabalhador));
}

async function executar(lojaId: string): Promise<ResultadoSync> {
  const C = schema.mlContas;
  const [conta] = await db.select().from(C).where(eq(C.lojaId, lojaId));
  if (!conta) return { novos: 0, atualizados: 0, pendente: false, lidos: 0, erro: "Mercado Livre não conectado." };
  const inicio = new Date();
  const base = `/orders/search?seller=${conta.mlUserId}&limit=${POR_PAGINA}`;
  let novos = 0, atualizados = 0, lidos = 0;

  try {
    if (!conta.cargaConcluida) {
      // Carga inicial em ordem de data: o cursor avança e cada lote recomeça do offset 0.
      const desde = conta.cargaCursor ?? conta.buscarDesde;
      let ultimo: Date | null = null, acabou = false;
      for (let pag = 0; pag < PAGINAS_POR_LOTE; pag++) {
        const b = await getMl<Busca>(lojaId,
          `${base}&sort=date_asc&order.date_created.from=${encodeURIComponent(dataMl(desde))}&offset=${pag * POR_PAGINA}`);
        const r = await gravar(lojaId, b.results);
        novos += r.novos; atualizados += r.atualizados; lidos += b.results.length;
        if (b.results.length) ultimo = new Date(b.results.at(-1)!.date_created);
        if (b.results.length < POR_PAGINA || (pag + 1) * POR_PAGINA >= b.paging.total) { acabou = true; break; }
      }
      await db.update(C).set(acabou
        ? { cargaConcluida: true, cargaCursor: null, ultimaSync: conta.criadoEm, ultimoErro: null }
        : { cargaCursor: ultimo, ultimoErro: null },
      ).where(eq(C.lojaId, lojaId));
      if (!acabou) return { novos, atualizados, lidos, pendente: true };
      // Terminou a carga: segue para pegar o que mudou enquanto ela rodava.
    }

    const [c2] = await db.select({ ultimaSync: C.ultimaSync }).from(C).where(eq(C.lojaId, lojaId));
    // Margem de 10 minutos: o ML às vezes registra a alteração com atraso.
    const desde = new Date((c2?.ultimaSync ?? conta.buscarDesde).getTime() - 10 * 60_000);
    for (let pag = 0; pag < 40; pag++) {
      const b = await getMl<Busca>(lojaId,
        `${base}&sort=date_desc&order.date_last_updated.from=${encodeURIComponent(dataMl(desde))}&offset=${pag * POR_PAGINA}`);
      const r = await gravar(lojaId, b.results);
      novos += r.novos; atualizados += r.atualizados; lidos += b.results.length;
      if (b.results.length < POR_PAGINA || (pag + 1) * POR_PAGINA >= b.paging.total) break;
    }
    await preencherFretes(lojaId, conta.mlUserId);
    await db.update(C).set({ ultimaSync: inicio, ultimoErro: null }).where(eq(C.lojaId, lojaId));
    // Ads e fatura: a cada 10 minutos. Erro aqui não derruba a leitura das vendas.
    const custos = await sincronizarCustos(lojaId).catch(() => false);
    return { novos, atualizados, lidos, pendente: false, custos };
  } catch (e) {
    const erro = e instanceof Error ? e.message : String(e);
    await db.update(C).set({ ultimoErro: erro }).where(eq(C.lojaId, lojaId));
    return { novos, atualizados, lidos, pendente: false, erro };
  }
}

// Uma sincronização por loja de cada vez (várias abas abertas não duplicam o trabalho).
const g = globalThis as unknown as { __syncMl?: Map<string, Promise<ResultadoSync>> };
const emAndamento = (g.__syncMl ??= new Map());

export function sincronizar(lojaId: string): Promise<ResultadoSync> {
  let p = emAndamento.get(lojaId);
  if (!p) {
    p = executar(lojaId).finally(() => emAndamento.delete(lojaId));
    emAndamento.set(lojaId, p);
  }
  return p;
}

import "server-only";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { garantirMesAberto, idDoFornecedor, ligarRefs, type NovoLancamento } from "./lancamentos";
import { hojeBR } from "./recorrencias";

/**
 * Fornecedores: quem são, quanto já foi pago, o que está a pagar.
 *
 * Um pagamento a fornecedor é um lançamento de saída comum, com `fornecedor_id`
 * e a categoria "Fornecedor". Por isso ele aparece sozinho em Lançamentos, Início,
 * Mês a mês, Relatórios, fluxo de caixa e no Jarvis, sem nenhuma cópia.
 */

const L = schema.lancamentos;
const F = schema.fornecedores;

/** Mês (AAAA-MM) de `meses` atrás a partir de hoje. */
function mesMenos(meses: number) {
  const [a, m] = hojeBR().slice(0, 7).split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 - meses, 1));
  return d.toISOString().slice(0, 7);
}

/** Últimos `n` meses (AAAA-MM), do mais antigo ao atual. */
export function ultimosMeses(n: number) {
  return Array.from({ length: n }, (_, i) => mesMenos(n - 1 - i));
}

/** Painel de todos os fornecedores com os números da loja. */
export async function painelFornecedores(lojaId: string) {
  const hoje = hojeBR();
  const mes = hoje.slice(0, 7);
  const meses = ultimosMeses(6);
  const desde = `${meses[0]}-01`;
  const daLoja = sql`l.loja_id = ${lojaId} and l.tipo = 'saida' and l.fornecedor_id = "fornecedores"."id"`;

  const rows = await db
    .select({
      id: F.id, nome: F.nome, cidade: F.cidade, contato: F.contato, obs: F.obs, ativo: F.ativo,
      totalPago: sql<string>`(select coalesce(sum(l.valor),0) from ${L} l where ${daLoja} and l.status = 'pago')`,
      pagoMes: sql<string>`(select coalesce(sum(l.valor),0) from ${L} l where ${daLoja} and l.status = 'pago' and to_char(l.data,'YYYY-MM') = ${mes})`,
      aPagar: sql<string>`(select coalesce(sum(l.valor),0) from ${L} l where ${daLoja} and l.status = 'pendente')`,
      vencido: sql<string>`(select coalesce(sum(l.valor),0) from ${L} l where ${daLoja} and l.status = 'pendente' and l.data < ${hoje})`,
      qtdPagos: sql<number>`(select count(*)::int from ${L} l where ${daLoja} and l.status = 'pago')`,
      qtdPendentes: sql<number>`(select count(*)::int from ${L} l where ${daLoja} and l.status = 'pendente')`,
      ultimoPagamento: sql<string | null>`(select max(l.data)::text from ${L} l where ${daLoja} and l.status = 'pago')`,
      proximoVencimento: sql<string | null>`(select min(l.data)::text from ${L} l where ${daLoja} and l.status = 'pendente')`,
      pares: sql<number>`(select coalesce(sum(l.pares),0)::int from ${L} l where ${daLoja})`,
      refs: sql<string | null>`(select string_agg(distinct p.ref, ', ') from ${schema.lancamentoProdutos} lp
        join ${L} l on l.id = lp.lancamento_id join ${schema.produtos} p on p.id = lp.produto_id where ${daLoja})`,
      porMes: sql<{ mes: string; total: string }[] | null>`(select json_agg(json_build_object('mes', x.mes, 'total', x.total)) from (
        select to_char(l.data,'YYYY-MM') as mes, sum(l.valor) as total from ${L} l
        where ${daLoja} and l.status = 'pago' and l.data >= ${desde} group by 1) x)`,
    })
    .from(F)
    .orderBy(asc(F.nome));

  const fornecedores = rows.map((r) => {
    const mapa = new Map((r.porMes ?? []).map((x) => [x.mes, Number(x.total)]));
    return {
      ...r,
      totalPago: Number(r.totalPago), pagoMes: Number(r.pagoMes), aPagar: Number(r.aPagar), vencido: Number(r.vencido),
      qtdPagos: Number(r.qtdPagos), qtdPendentes: Number(r.qtdPendentes), pares: Number(r.pares),
      serie: meses.map((m) => mapa.get(m) ?? 0),
    };
  }).sort((a, b) =>
    Number(b.ativo) - Number(a.ativo) || b.vencido - a.vencido || b.aPagar - a.aPagar
    || b.totalPago - a.totalPago || a.nome.localeCompare(b.nome, "pt-BR"));

  const soma = (k: "pagoMes" | "aPagar" | "vencido" | "totalPago") => fornecedores.reduce((s, f) => s + f[k], 0);
  return {
    hoje, mes, meses, fornecedores,
    totais: {
      pagoMes: soma("pagoMes"), aPagar: soma("aPagar"), vencido: soma("vencido"), totalPago: soma("totalPago"),
      ativos: fornecedores.filter((f) => f.ativo).length,
      comPendencia: fornecedores.filter((f) => f.aPagar > 0).length,
    },
  };
}

export type PainelFornecedores = Awaited<ReturnType<typeof painelFornecedores>>;

/** Um fornecedor com os números e o total pago mês a mês (últimos 12 meses). */
export async function fornecedorDetalhe(lojaId: string, id: string) {
  const painel = await painelFornecedores(lojaId);
  const f = painel.fornecedores.find((x) => x.id === id);
  if (!f) return null;
  const meses = ultimosMeses(12);
  const rows = await db
    .select({ mes: sql<string>`to_char(${L.data},'YYYY-MM')`, total: sql<string>`sum(${L.valor})`, pares: sql<number>`coalesce(sum(${L.pares}),0)::int` })
    .from(L)
    .where(and(eq(L.lojaId, lojaId), eq(L.fornecedorId, id), eq(L.tipo, "saida"), eq(L.status, "pago"), sql`${L.data} >= ${`${meses[0]}-01`}`))
    .groupBy(sql`1`);
  const mapa = new Map(rows.map((r) => [r.mes, Number(r.total)]));
  return { ...f, hoje: painel.hoje, porMes: meses.map((m) => ({ mes: m, total: mapa.get(m) ?? 0 })) };
}

// ---------------------------------------------------------------- Cadastro ---

export class NomeRepetidoError extends Error {
  constructor(nome: string) {
    super(`Já existe um fornecedor chamado "${nome}".`);
  }
}

export type DadosFornecedor = { nome: string; cidade?: string | null; contato?: string | null; obs?: string | null; ativo?: boolean };

/** Cria (sem id) ou atualiza um fornecedor. O nome não pode repetir (maiúsculas não contam). */
export async function salvarFornecedor(dados: DadosFornecedor, id?: string) {
  const nome = dados.nome.trim();
  const [repetido] = await db.select({ id: F.id }).from(F)
    .where(and(sql`lower(${F.nome}) = lower(${nome})`, id ? ne(F.id, id) : undefined)).limit(1);
  if (repetido) throw new NomeRepetidoError(nome);
  const valores = { nome, cidade: dados.cidade || null, contato: dados.contato || null, obs: dados.obs || null, ativo: dados.ativo ?? true };
  if (id) {
    const [row] = await db.update(F).set(valores).where(eq(F.id, id)).returning();
    return row ?? null;
  }
  const [row] = await db.insert(F).values(valores).returning();
  return row;
}

// --------------------------------------------------------------- Pagamento ---

/** Soma `dias` a uma data AAAA-MM-DD. */
function somarDias(data: string, dias: number) {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Mesmo dia `n` meses depois (31/01 + 1 mês = 28/02). */
function somarMeses(data: string, n: number) {
  const [a, m, dia] = data.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m - 1 + n + 1, 0)).getUTCDate();
  const d = new Date(Date.UTC(a, m - 1 + n, Math.min(dia, ultimo)));
  return d.toISOString().slice(0, 10);
}

/** Divide o total em `n` parcelas; os centavos que sobram vão para a primeira. */
export function dividir(total: number, n: number) {
  const centavos = Math.round(total * 100);
  const base = Math.floor(centavos / n);
  return Array.from({ length: n }, (_, i) => (base + (i === 0 ? centavos - base * n : 0)) / 100);
}

export type NovoPagamento = {
  lojaId: string;
  fornecedor: string;
  /** Valor total (dividido entre as parcelas). */
  valor: number;
  /** Data do pagamento ou do 1º vencimento. */
  data: string;
  status: "pago" | "pendente";
  parcelas: number;
  /** "mensal" = mesmo dia nos meses seguintes; "30" = a cada 30 dias (boleto 30/60/90). */
  intervalo: "mensal" | "30";
  categoriaId: string | null;
  contaId: string | null;
  meioId: string | null;
  descricao: string | null;
  pares: number | null;
  refs: string[];
  link: string | null;
  obs: string | null;
};

/**
 * Registra um pagamento a fornecedor, à vista ou parcelado. Cada parcela vira um lançamento
 * de saída; parcelas com vencimento depois de hoje ficam "a pagar" mesmo que a primeira esteja paga.
 * Tudo numa transação.
 */
export async function registrarPagamento(p: NovoPagamento) {
  const hoje = hojeBR();
  const valores = dividir(p.valor, p.parcelas);
  const datas = valores.map((_, i) => (p.intervalo === "30" ? somarDias(p.data, 30 * i) : somarMeses(p.data, i)));
  for (const d of new Set(datas.map((x) => x.slice(0, 7)))) await garantirMesAberto(p.lojaId, `${d}-01`);

  const base = p.descricao?.trim() || `Pagamento ${p.fornecedor.split("|")[0].trim()}`;
  return db.transaction(async (tx) => {
    const fornecedorId = await idDoFornecedor(tx, p.fornecedor);
    const criados = [];
    for (let i = 0; i < valores.length; i++) {
      const linha: NovoLancamento = {
        lojaId: p.lojaId, tipo: "saida", data: datas[i], valor: valores[i].toFixed(2),
        descricao: p.parcelas > 1 ? `${base} (${i + 1}/${p.parcelas})` : base,
        categoriaId: p.categoriaId, contaId: p.contaId, meioId: p.meioId, fornecedorId,
        status: p.status === "pago" && datas[i] <= hoje ? "pago" : "pendente",
        pares: i === 0 ? p.pares : null, link: p.link, obs: p.obs,
      };
      const [row] = await tx.insert(L).values(linha).returning();
      await ligarRefs(tx, row.id, p.lojaId, fornecedorId, p.refs);
      criados.push(row);
    }
    return { fornecedorId, criados };
  });
}

/** Id da categoria "Fornecedor" que vale para a loja (cria se não existir). */
export async function categoriaFornecedor(lojaId: string) {
  const C = schema.categorias;
  const [c] = await db.select({ id: C.id }).from(C)
    .where(and(sql`lower(${C.nome}) = 'fornecedor'`, sql`(${C.lojaId} is null or ${C.lojaId} = ${lojaId})`)).limit(1);
  if (c) return c.id;
  const [nova] = await db.insert(C).values({ nome: "Fornecedor" }).onConflictDoNothing().returning({ id: C.id });
  return nova?.id ?? null;
}

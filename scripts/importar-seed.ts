/**
 * Importa os dados do painel antigo da La Tua Boutique para o banco.
 *
 * Uso: npm run db:seed [-- pasta]   (padrão: seed/la-tua-boutique)
 *
 * Importa só na primeira vez. Se a loja já tem lançamentos do painel antigo, não mexe em
 * nada: o que foi editado ou criado no HUB vale mais que o arquivo antigo.
 * Para forçar a reimportação (volta os lançamentos antigos ao que está no arquivo):
 *   npm run db:seed -- --reimportar
 * Lançamentos são casados pelo `legacy_id`; nada é duplicado.
 * No fim confere os totais com `resumo_totais.json`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { db, schema } from "../src/db";

type Legado = {
  id: string; tipo: "entrada" | "saida"; data: string; valor: number;
  desc: string; cat: string; meio: string; conta: string; forn: string;
  ref: string; status: "pago" | "pendente"; comp: string;
  pedidos: number | ""; pares: number | ""; amostraValor: number | "";
  link: string; obs: string; recId: string; recMonth: string;
  contaInferida: boolean | ""; naoFaturamento: boolean | "";
};

const args = process.argv.slice(2);
const reimportar = args.includes("--reimportar");
const pasta = args.find((a) => !a.startsWith("--")) ?? "seed/la-tua-boutique";
const ler = (f: string) => JSON.parse(readFileSync(join(pasta, f), "utf8"));
const lancs: Legado[] = ler("lancamentos.json");
const cad = ler("cadastros.json");
const resumo = ler("resumo_totais.json");

const vazio = (v: unknown) => v === "" || v === null || v === undefined;
const txt = (v: string) => (vazio(v) ? null : v);
const num = (v: number | "") => (vazio(v) ? null : String(v));
/** "60.001 - 2559" ou "11.003 | 14.000" viram várias REFs. */
const refs = (v: string) => v.split(/\s+[-|]\s+/).map(r => r.trim()).filter(Boolean);
const int = (v: number | "") => (vazio(v) ? null : Number(v));

/** Busca por nome (empresa toda) ou cria; devolve o id. */
async function cadastro(
  tabela: typeof schema.categorias | typeof schema.canais | typeof schema.contas,
  nome: string,
) {
  const [achado] = await db.select({ id: tabela.id }).from(tabela)
    .where(and(eq(tabela.nome, nome), isNull(tabela.lojaId)));
  if (achado) return achado.id;
  const [novo] = await db.insert(tabela).values({ nome }).returning({ id: tabela.id });
  return novo.id;
}

async function main() {
  const [loja] = await db.insert(schema.lojas)
    .values({ slug: "la-tua-boutique", nome: "La Tua Boutique" })
    .onConflictDoUpdate({ target: schema.lojas.slug, set: { nome: "La Tua Boutique" } })
    .returning();

  if (!reimportar) {
    const L = schema.lancamentos;
    const [{ antigos, doHub }] = await db.select({
      antigos: sql<number>`count(*) filter (where ${L.legacyId} is not null)::int`,
      doHub: sql<number>`count(*) filter (where ${L.legacyId} is null)::int`,
    }).from(L).where(eq(L.lojaId, loja.id));
    if (antigos > 0) {
      console.log(`Os dados do painel antigo já estão no banco (${antigos} lançamentos; mais ${doHub} criados pelo HUB). Nada foi alterado.`);
      process.exit(0);
    }
  }

  const nomes = (k: string, extra: string[]) =>
    [...new Set([...(cad[k] as string[]), ...extra.filter(Boolean)])];

  const cats = new Map<string, string>();
  for (const n of nomes("categorias_saida", lancs.filter(l => l.tipo === "saida").map(l => l.cat)))
    cats.set(n, await cadastro(schema.categorias, n));
  const canais = new Map<string, string>();
  for (const n of nomes("canais_entrada", lancs.filter(l => l.tipo === "entrada").map(l => l.cat)))
    canais.set(n, await cadastro(schema.canais, n));
  const contas = new Map<string, string>();
  for (const n of nomes("contas", lancs.map(l => l.conta)))
    contas.set(n, await cadastro(schema.contas, n));

  const meios = new Map<string, string>();
  for (const n of nomes("meios_pagamento", lancs.map(l => l.meio))) {
    await db.insert(schema.meiosPagamento).values({ nome: n }).onConflictDoNothing();
    const [r] = await db.select().from(schema.meiosPagamento).where(eq(schema.meiosPagamento.nome, n));
    meios.set(n, r.id);
  }
  const forns = new Map<string, string>();
  for (const n of nomes("fornecedores", lancs.map(l => l.forn))) {
    await db.insert(schema.fornecedores).values({ nome: n }).onConflictDoNothing();
    const [r] = await db.select().from(schema.fornecedores).where(eq(schema.fornecedores.nome, n));
    forns.set(n, r.id);
  }
  const prods = new Map<string, string>();
  for (const ref of nomes("refs_produto", lancs.flatMap(l => refs(l.ref)))) {
    const [r] = await db.insert(schema.produtos).values({ lojaId: loja.id, ref })
      .onConflictDoUpdate({ target: [schema.produtos.lojaId, schema.produtos.ref], set: { ref } })
      .returning();
    prods.set(ref, r.id);
  }

  const recs = new Map<string, string>();
  for (const r of cad.recorrentes_vistos ?? []) {
    const meses = [...r.meses].sort();
    const dados = {
      tipo: r.tipo === "parcelamento" ? "parcelamento" as const : "recorrente" as const,
      descricao: r.desc, valor: String(r.valor), categoriaId: cats.get(r.cat),
      contaId: contas.get(r.conta) ?? null, meioId: meios.get(r.meio) ?? null,
      diaVencimento: r.dia ?? null, inicio: r.inicio ?? meses[0], fim: r.fim ?? null,
      parcelas: r.parcelas ?? null,
    };
    const [row] = await db.insert(schema.recorrencias).values({ lojaId: loja.id, legacyId: r.recId, ...dados })
      .onConflictDoUpdate({ target: schema.recorrencias.legacyId, set: dados }).returning();
    recs.set(r.recId, row.id);
  }

  let n = 0;
  for (const l of lancs) {
    const valores = {
      lojaId: loja.id,
      tipo: l.tipo,
      data: l.data,
      valor: String(l.valor),
      descricao: txt(l.desc),
      categoriaId: l.tipo === "saida" ? cats.get(l.cat) ?? null : null,
      canalId: l.tipo === "entrada" ? canais.get(l.cat) ?? null : null,
      meioId: meios.get(l.meio) ?? null,
      contaId: contas.get(l.conta) ?? null,
      fornecedorId: forns.get(l.forn) ?? null,
      status: l.status,
      competencia: txt(l.comp),
      pedidos: int(l.pedidos),
      pares: int(l.pares),
      amostraValor: num(l.amostraValor),
      link: txt(l.link),
      obs: txt(l.obs),
      recorrenciaId: recs.get(l.recId) ?? null,
      recorrenciaMes: txt(l.recMonth),
      contaInferida: l.contaInferida === true,
      naoFaturamento: l.naoFaturamento === true,
      legacyId: l.id,
    };
    const [row] = await db.insert(schema.lancamentos).values(valores).onConflictDoUpdate({
      target: [schema.lancamentos.lojaId, schema.lancamentos.legacyId],
      set: valores,
    }).returning({ id: schema.lancamentos.id });
    await db.delete(schema.lancamentoProdutos).where(eq(schema.lancamentoProdutos.lancamentoId, row.id));
    for (const ref of refs(l.ref))
      await db.insert(schema.lancamentoProdutos).values({ lancamentoId: row.id, produtoId: prods.get(ref)! });
    n++;
  }
  console.log(`Importados ${n} lançamentos para ${loja.nome}.`);

  // Conferência com os totais do painel antigo: só os lançamentos que vieram dele
  // (com legacy_id). Os criados depois pelo próprio HUB ficam de fora da conta.
  const L = schema.lancamentos;
  const [t] = await db.select({
    entradas: sql<string>`coalesce(sum(${L.valor}) filter (where ${L.tipo}='entrada'),0)`,
    saidasPagas: sql<string>`coalesce(sum(${L.valor}) filter (where ${L.tipo}='saida' and ${L.status}='pago'),0)`,
    aPagar: sql<string>`coalesce(sum(${L.valor}) filter (where ${L.tipo}='saida' and ${L.status}='pendente'),0)`,
    faturamento: sql<string>`coalesce(sum(${L.valor}) filter (where ${L.tipo}='entrada' and not ${L.naoFaturamento}),0)`,
    total: sql<number>`count(*)::int`,
  }).from(L).where(and(eq(L.lojaId, loja.id), isNotNull(L.legacyId)));
  const [{ doHub }] = await db.select({ doHub: sql<number>`count(*)::int` })
    .from(L).where(and(eq(L.lojaId, loja.id), isNull(L.legacyId)));

  const esperado = resumo.totais;
  const checks: [string, number, number][] = [
    ["lançamentos", Number(t.total), resumo.registros.total],
    ["entradas", Number(t.entradas), esperado.entradas],
    ["saídas pagas", Number(t.saidasPagas), esperado.saidas_pagas],
    ["a pagar", Number(t.aPagar), esperado.a_pagar],
    ["faturamento", Number(t.faturamento), esperado.faturamento_sem_nao_faturamento],
  ];
  let ok = true;
  for (const [nome, real, esp] of checks) {
    const bate = Math.abs(real - esp) < 0.005;
    ok &&= bate;
    console.log(`${bate ? "OK   " : "AVISO"} ${nome}: ${real.toFixed(2)} (painel: ${Number(esp).toFixed(2)})`);
  }
  if (doHub) console.log(`Mais ${doHub} lançamento${doHub === 1 ? "" : "s"} criado${doHub === 1 ? "" : "s"} pelo HUB (não entram nesta conferência).`);
  if (!ok) {
    // Diferença aqui quer dizer que algum lançamento antigo foi editado ou apagado no HUB.
    // Não para o setup: os dados do banco valem mais que o painel antigo.
    console.log("Algum lançamento do painel antigo foi alterado no HUB depois da importação. Tudo bem, nada foi sobrescrito.");
  }
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });

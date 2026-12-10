import "server-only";
import { mesAnterior } from "@/lib/formato";
import * as ml from "@/modules/mercado-livre/consultas";
import { entradasPorCanal, listarLancamentos, resumoPorMes, saidasPorCategoria, totais } from "./consultas";
import { painelRecorrencias } from "./recorrencias";
import { resultadoReal, resultadosReais } from "./resultado-real";

/**
 * Relatório completo de um mês: totais com comparação (mês anterior e média),
 * categorias, canais, fornecedores, recorrentes, fluxo dia a dia, maiores
 * lançamentos, pendências e, quando houver, as vendas do Mercado Livre.
 */

type Item = { id: string | null; nome: string; total: number; qtd: number };

/** Junta o mês com o anterior pelo nome: { nome, atual, anterior }. Mais gasto primeiro. */
function comparar(atual: Item[], anterior: Item[]) {
  const ant = new Map(anterior.map((i) => [i.nome, i.total]));
  const nomes = new Set([...atual.map((i) => i.nome), ...anterior.map((i) => i.nome)]);
  return [...nomes]
    .map((nome) => {
      const a = atual.find((i) => i.nome === nome);
      return { id: a?.id ?? anterior.find((i) => i.nome === nome)?.id ?? null, nome,
        atual: a?.total ?? 0, qtd: a?.qtd ?? 0, anterior: ant.get(nome) ?? 0 };
    })
    .sort((x, y) => y.atual - x.atual || y.anterior - x.anterior);
}

/** Meses (AAAA-MM) com algum dado: lançamentos ou vendas do Mercado Livre. Mais recente primeiro. */
export async function mesesDoRelatorio(lojaId: string) {
  const [fin, vendas, reais] = await Promise.all([resumoPorMes(lojaId), ml.mesesComVendas(lojaId), resultadosReais(lojaId)]);
  return [...new Set([...fin.map((f) => f.mes), ...vendas, ...reais.map((r) => r.mes)])].sort().reverse();
}

/** Um quadro por mês do ano (jan a dez), com o resumo de cada um. */
export async function anoEmMeses(lojaId: string, ano: string) {
  const [fin, vendas, reais] = await Promise.all([resumoPorMes(lojaId), ml.porMes(lojaId), resultadosReais(lojaId)]);
  return Array.from({ length: 12 }, (_, i) => {
    const mes = `${ano}-${String(i + 1).padStart(2, "0")}`;
    const f = fin.find((x) => x.mes === mes);
    const v = vendas.find((x) => x.mes === mes);
    const real = reais.find((x) => x.mes === mes);
    return {
      mes,
      temDados: Boolean(f || v?.pedidos || real),
      /** Resultado real fechado (vendas → lucro real), quando existe. */
      real: real ? { vendas: real.aprovadas, lucroReal: real.lucroReal } : null,
      faturamento: f?.faturamento ?? 0,
      saidas: f?.saidasPagas ?? 0,
      resultado: f?.resultado ?? 0,
      vendasMl: v?.bruto ?? 0,
    };
  });
}

export async function relatorioDoMes(lojaId: string, mes: string) {
  const ant = mesAnterior(mes);
  const ano = mes.slice(0, 4);
  const [doMes, doAnterior, porMes, cats, catsAnt, cans, cansAnt, lancs, recs, vendasMl, vendasMlAnt, topMl, real, realAnterior] =
    await Promise.all([
      totais(lojaId, mes),
      totais(lojaId, ant),
      resumoPorMes(lojaId),
      saidasPorCategoria(lojaId, mes),
      saidasPorCategoria(lojaId, ant),
      entradasPorCanal(lojaId, mes),
      entradasPorCanal(lojaId, ant),
      listarLancamentos(lojaId, { mes }),
      painelRecorrencias(lojaId),
      ml.resumo(lojaId, mes),
      ml.resumo(lojaId, ant),
      ml.maisVendidos(lojaId, mes, 6),
      resultadoReal(lojaId, mes),
      resultadoReal(lojaId, ant),
    ]);

  // Média dos meses com lançamento (sem contar o próprio mês), para dar escala.
  const outros = porMes.filter((p) => p.mes !== mes);
  const media = (f: (p: (typeof porMes)[number]) => number) =>
    outros.length ? outros.reduce((s, p) => s + f(p), 0) / outros.length : 0;

  // Acumulado do ano até este mês.
  const doAno = porMes.filter((p) => p.mes.startsWith(ano) && p.mes <= mes);
  const melhor = doAno.toSorted((a, b) => b.resultado - a.resultado)[0];
  const pior = doAno.toSorted((a, b) => a.resultado - b.resultado)[0];
  const posicao = doAno.toSorted((a, b) => b.faturamento - a.faturamento).findIndex((p) => p.mes === mes) + 1;

  // Fluxo de caixa dia a dia (entradas e saídas pagas acumuladas).
  const [a, m] = mes.split("-").map(Number);
  const dias = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const fluxo = Array.from({ length: dias }, (_, i) => ({ dia: i + 1, entradas: 0, saidas: 0 }));
  for (const l of lancs) {
    const d = Number(l.data.slice(8, 10)) - 1;
    if (l.tipo === "entrada") fluxo[d].entradas += l.valor;
    else if (l.status === "pago") fluxo[d].saidas += l.valor;
  }

  // Fornecedores: para quem foi o dinheiro (saídas pagas com fornecedor).
  const forn = new Map<string, { nome: string; total: number; qtd: number; refs: Set<string> }>();
  for (const l of lancs) {
    if (l.tipo !== "saida" || l.status !== "pago" || !l.fornecedor) continue;
    const f = forn.get(l.fornecedor) ?? { nome: l.fornecedor, total: 0, qtd: 0, refs: new Set<string>() };
    f.total += l.valor;
    f.qtd += 1;
    l.refs?.split(", ").forEach((r) => f.refs.add(r));
    forn.set(l.fornecedor, f);
  }
  const fornecedores = [...forn.values()]
    .map((f) => ({ ...f, refs: [...f.refs].sort() }))
    .sort((x, y) => y.total - x.total);

  // Recorrentes: situação de cada uma neste mês.
  const recorrentes = recs.itens
    .map((r) => {
      const s = r.meses.find((x) => x.mes === mes);
      return s ? { id: r.id, descricao: r.descricao, tipo: r.tipo, previsto: r.valor, situacao: s.situacao, pago: s.valor,
        parcela: r.tipo === "parcelamento" && r.inicio ? r.meses.findIndex((x) => x.mes === mes) + 1 : null,
        parcelas: r.parcelas, categoria: r.categoria } : null;
    })
    .filter((r) => r !== null);

  const saidas = lancs.filter((l) => l.tipo === "saida");
  const entradas = lancs.filter((l) => l.tipo === "entrada");

  return {
    mes,
    anterior: ant,
    /** Resultado real do mês (por competência), se foi fechado. */
    real,
    realAnterior,
    doMes,
    doAnterior,
    temAnterior: doAnterior.qtd > 0,
    media: {
      meses: outros.length,
      faturamento: media((p) => p.faturamento),
      saidasPagas: media((p) => p.saidasPagas),
      resultado: media((p) => p.resultado),
    },
    ano: {
      ano,
      meses: doAno.length,
      faturamento: doAno.reduce((s, p) => s + p.faturamento, 0),
      saidasPagas: doAno.reduce((s, p) => s + p.saidasPagas, 0),
      resultado: doAno.reduce((s, p) => s + p.resultado, 0),
      melhor,
      pior,
      /** Lugar do mês no ranking de faturamento do ano (1 = maior). */
      posicao,
    },
    categorias: comparar(cats, catsAnt),
    canais: comparar(cans, cansAnt),
    fornecedores,
    recorrentes,
    fluxo,
    maioresSaidas: saidas.filter((l) => l.status === "pago").toSorted((x, y) => y.valor - x.valor).slice(0, 5),
    maioresEntradas: entradas.toSorted((x, y) => y.valor - x.valor).slice(0, 5),
    pendentes: saidas.filter((l) => l.status === "pendente"),
    qtdEntradas: entradas.length,
    qtdSaidas: saidas.length,
    mercadoLivre: vendasMl.pedidos || vendasMl.cancelados
      ? { ...vendasMl, anterior: vendasMlAnt, maisVendidos: topMl }
      : null,
  };
}

export type RelatorioMes = Awaited<ReturnType<typeof relatorioDoMes>>;

import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { mesValido } from "@/lib/formato";
import { cadastrosComUso, listarLancamentos, resumoPorMes } from "@/modules/financeiro/consultas";
import { projecaoCaixa } from "@/modules/financeiro/caixa";
import { painelRecorrencias } from "@/modules/financeiro/recorrencias";
import { relatorioDoMes } from "@/modules/financeiro/relatorios";
import { resultadosReais } from "@/modules/financeiro/resultado-real";
import * as ml from "@/modules/mercado-livre/consultas";

/**
 * Ferramentas do Jarvis. TODAS são só de leitura: nenhuma cria, altera ou apaga dados.
 * A única "ação" é abrir_pagina, que só devolve um endereço para a tela navegar.
 */

type Tool = Anthropic.Beta.BetaTool;

const MES = { type: "string", description: "Mês no formato AAAA-MM (ex.: 2026-11)." } as const;

export const FERRAMENTAS: Tool[] = [
  {
    name: "relatorio_do_mes",
    description:
      "Relatório completo de um mês: caixa (entradas, faturamento, saídas pagas, a pagar, resultado), comparação com o mês anterior e com a média, " +
      "resultado real por competência (vendas → lucro real) quando o mês foi fechado, saídas por categoria, entradas por canal, fornecedores pagos, " +
      "situação das despesas recorrentes, maiores saídas e entradas, contas pendentes e vendas do Mercado Livre do mês.",
    input_schema: { type: "object", properties: { mes: MES }, required: ["mes"], additionalProperties: false },
  },
  {
    name: "historico_mensal",
    description:
      "Linha do tempo mês a mês: faturamento, saídas pagas e resultado de caixa; lucro real dos meses fechados; vendas do Mercado Livre. " +
      "Use para comparar meses, achar o melhor/pior mês ou ver tendência.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "despesas_recorrentes",
    description:
      "Despesas recorrentes e parcelamentos: valor, dia de vencimento, situação no mês de hoje (pago, pendente, falta lançar), " +
      "meses atrasados, parcela atual, custo mensal e quanto falta pagar no mês.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "buscar_lancamentos",
    description:
      "Procura lançamentos (entradas e saídas do caixa). Filtros opcionais: mês, tipo, status e texto (busca em descrição, observação, fornecedor e REF de produto). " +
      "Devolve a soma, a quantidade e os lançamentos mais recentes.",
    input_schema: {
      type: "object",
      properties: {
        mes: { type: ["string", "null"], description: "AAAA-MM ou null para todos os meses." },
        tipo: { type: ["string", "null"], enum: ["entrada", "saida", null] },
        status: { type: ["string", "null"], enum: ["pago", "pendente", null] },
        texto: { type: ["string", "null"], description: "Trecho para procurar, ou null." },
        limite: { type: ["integer", "null"], description: "Quantos lançamentos listar (padrão 15, máximo 40)." },
      },
      required: ["mes", "tipo", "status", "texto", "limite"],
      additionalProperties: false,
    },
  },
  {
    name: "ranking_geral",
    description:
      "Ranking de todo o período (desde o início dos dados): fornecedores (quanto foi pago a cada um), categorias de saída, canais de venda ou produtos (REF).",
    input_schema: {
      type: "object",
      properties: { de: { type: "string", enum: ["fornecedores", "categorias", "canais", "produtos"] } },
      required: ["de"],
      additionalProperties: false,
    },
  },
  {
    name: "mercado_livre",
    description:
      "Vendas do Mercado Livre lidas da API oficial: pedidos, unidades, valor bruto, tarifas, frete, líquido, ticket médio, cancelados e produtos mais vendidos. " +
      "Período: um dia (AAAA-MM-DD) ou um mês (AAAA-MM).",
    input_schema: {
      type: "object",
      properties: { periodo: { type: "string", description: "AAAA-MM-DD ou AAAA-MM." } },
      required: ["periodo"],
      additionalProperties: false,
    },
  },
  {
    name: "fluxo_de_caixa",
    description:
      "Previsão do caixa para os próximos 90 dias: saldo de hoje (informado pelo dono + lançamentos depois), ritmo médio de entradas e saídas, " +
      "saldo previsto em 30/60/90 dias com faixa pior/melhor, dia mais apertado, se fica negativo e as contas a pagar (fixas e pendentes) com data. " +
      "Use para \"como fica o caixa\", \"quanto vou ter daqui a X dias\", \"vai faltar dinheiro\". base: caixa (lançamentos, padrão) ou vendas (Mercado Livre).",
    input_schema: {
      type: "object",
      properties: { base: { type: ["string", "null"], enum: ["caixa", "vendas", null] } },
      required: ["base"],
      additionalProperties: false,
    },
  },
  {
    name: "abrir_pagina",
    description:
      "Abre uma tela do HUB para o usuário ver. Use quando ele pedir para abrir, mostrar, ir para ou ver uma tela. " +
      "inicio = painel inicial; lancamentos = lista de lançamentos; recorrentes = despesas recorrentes; meses = mês a mês; " +
      "relatorios = relatório do mês; caixa = fluxo de caixa futuro (próximos 90 dias); cadastros = categorias, fornecedores etc.; mercado_livre = vendas do Mercado Livre.",
    input_schema: {
      type: "object",
      properties: {
        pagina: { type: "string", enum: ["inicio", "lancamentos", "recorrentes", "meses", "relatorios", "caixa", "cadastros", "mercado_livre"] },
        mes: { type: ["string", "null"], description: "AAAA-MM para abrir já no mês, ou null." },
      },
      required: ["pagina", "mes"],
      additionalProperties: false,
    },
  },
];

const ROTAS: Record<string, string> = {
  inicio: "/",
  lancamentos: "/lancamentos",
  recorrentes: "/lancamentos?aba=recorrentes",
  meses: "/meses",
  relatorios: "/relatorios",
  caixa: "/caixa",
  cadastros: "/cadastros",
  mercado_livre: "/mercado-livre",
};

/** Arredonda para não mandar 0.30000000000000004 ao modelo. */
const r2 = (v: number) => Math.round(v * 100) / 100;

function limpar<T>(v: T): T {
  return JSON.parse(JSON.stringify(v, (_, x) => (typeof x === "number" ? r2(x) : x)));
}

type Entrada = Record<string, unknown>;
export type Resultado = { conteudo: string; abrir?: string; erro?: boolean };

const ok = (dados: unknown): Resultado => ({ conteudo: JSON.stringify(limpar(dados)) });
const erro = (msg: string): Resultado => ({ conteudo: msg, erro: true });
const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 80) : undefined);

export async function executar(nome: string, e: Entrada, lojaId: string): Promise<Resultado> {
  switch (nome) {
    case "relatorio_do_mes": {
      if (!mesValido(e.mes)) return erro("Mês inválido. Use AAAA-MM.");
      const r = await relatorioDoMes(lojaId, e.mes);
      return ok({
        mes: r.mes,
        caixa: r.temAnterior || r.doMes.qtd ? { doMes: r.doMes, mesAnterior: r.temAnterior ? r.doAnterior : null, media: r.media } : null,
        resultadoReal: r.real
          ? { ...r.real, atualizadoEm: undefined, obs: undefined }
          : "mês ainda não fechado (sem resultado real por competência)",
        resultadoRealMesAnterior: r.realAnterior ? { aprovadas: r.realAnterior.aprovadas, lucroReal: r.realAnterior.lucroReal } : null,
        ano: { ...r.ano, melhor: r.ano.melhor?.mes, pior: r.ano.pior?.mes },
        saidasPorCategoria: r.categorias.slice(0, 12).map(semId),
        entradasPorCanal: r.canais.map(semId),
        fornecedores: r.fornecedores.slice(0, 10),
        recorrentes: r.recorrentes.map(semId),
        maioresSaidas: r.maioresSaidas.map(resumoLanc),
        maioresEntradas: r.maioresEntradas.map(resumoLanc),
        pendentes: r.pendentes.map(resumoLanc),
        mercadoLivre: r.mercadoLivre,
      });
    }
    case "historico_mensal": {
      const [fin, reais, vendas] = await Promise.all([resumoPorMes(lojaId), resultadosReais(lojaId), ml.porMes(lojaId)]);
      const meses = [...new Set([...fin.map((f) => f.mes), ...reais.map((r) => r.mes), ...vendas.map((v) => v.mes)])].sort();
      return ok(meses.map((mes) => {
        const f = fin.find((x) => x.mes === mes);
        const real = reais.find((x) => x.mes === mes);
        const v = vendas.find((x) => x.mes === mes);
        return {
          mes,
          caixa: f ? { faturamento: f.faturamento, saidasPagas: f.saidasPagas, resultado: f.resultado, aPagar: f.aPagar } : null,
          resultadoReal: real ? { vendasAprovadas: real.aprovadas, lucroReal: real.lucroReal } : null,
          mercadoLivre: v ? { bruto: v.bruto, pedidos: v.pedidos } : null,
        };
      }));
    }
    case "despesas_recorrentes": {
      const p = await painelRecorrencias(lojaId);
      return ok({
        mesDeHoje: p.hoje,
        custoMensal: p.custoMensal,
        ativas: p.qtdAtivas,
        lancadasNoMes: p.lancadasNoMes,
        faltaPagarNoMes: p.faltaNoMes,
        itens: p.itens.map((i) => ({
          descricao: i.descricao, tipo: i.tipo, valor: i.valor, categoria: i.categoria, encerrada: i.encerrada,
          situacaoNoMes: i.situacaoHoje, vencimento: i.vencimentoHoje, mesesAtrasados: i.atrasados,
          parcela: i.parcelaAtual && i.parcelas ? `${i.parcelaAtual} de ${i.parcelas}` : null, totalPago: i.totalPago,
        })),
      });
    }
    case "buscar_lancamentos": {
      const mes = mesValido(e.mes) ? e.mes : undefined;
      const tipo = e.tipo === "entrada" || e.tipo === "saida" ? e.tipo : undefined;
      const status = e.status === "pago" || e.status === "pendente" ? e.status : undefined;
      const limite = Math.min(Math.max(Number(e.limite) || 15, 1), 40);
      const lista = await listarLancamentos(lojaId, { mes, tipo, status, busca: texto(e.texto) });
      return ok({
        encontrados: lista.length,
        soma: lista.reduce((s, l) => s + l.valor, 0),
        somaEntradas: lista.filter((l) => l.tipo === "entrada").reduce((s, l) => s + l.valor, 0),
        somaSaidas: lista.filter((l) => l.tipo === "saida").reduce((s, l) => s + l.valor, 0),
        lancamentos: lista.slice(0, limite).map(resumoLanc),
      });
    }
    case "ranking_geral": {
      const c = await cadastrosComUso(lojaId);
      if (e.de === "produtos") return ok(c.produtos.toSorted((a, b) => b.qtd - a.qtd).slice(0, 20));
      const lista = e.de === "categorias" ? c.categorias : e.de === "canais" ? c.canais : c.fornecedores;
      return ok(lista.filter((i) => i.qtd > 0).slice(0, 20).map(({ nome, qtd, total }) => ({ nome, qtd, total })));
    }
    case "mercado_livre": {
      const periodo = String(e.periodo ?? "");
      if (!/^\d{4}-\d{2}(-\d{2})?$/.test(periodo)) return erro("Período inválido. Use AAAA-MM-DD ou AAAA-MM.");
      const conta = await ml.situacaoConta(lojaId);
      if (!conta) return ok({ conectado: false, aviso: "O Mercado Livre ainda não foi conectado ao HUB (tela Mercado Livre)." });
      const [resumo, top] = await Promise.all([
        ml.resumo(lojaId, periodo),
        periodo.length === 7 ? ml.maisVendidos(lojaId, periodo, 6) : Promise.resolve(null),
      ]);
      return ok({
        conectado: true, conta: conta.apelido, ultimaAtualizacao: conta.ultimaSync, cargaInicialConcluida: conta.cargaConcluida,
        periodo, ...resumo, maisVendidos: top,
      });
    }
    case "fluxo_de_caixa": {
      const p = await projecaoCaixa(lojaId, e.base === "vendas" ? "vendas" : undefined);
      return ok({
        hoje: p.hoje,
        saldo: { hoje: p.saldo.hoje, informadoEm: p.saldo.data || null, origem: p.saldo.origem ?? "nao_informado", lancadoDepois: p.saldo.movimentos },
        ritmo: p.ritmo && { base: p.ritmo.base, entradaPorDia: p.ritmo.entradaDia, saidaPorDia: p.ritmo.saidaDia, sobraPorDia: p.ritmo.sobraDia, como: p.ritmo.como },
        basesDisponiveis: p.disponiveis,
        previsao: p.marcos,
        diaMaisApertado: p.menor,
        ficaNegativoEm: p.negativoEm,
        contasAPagar: p.contas,
      });
    }
    case "abrir_pagina": {
      const base = ROTAS[String(e.pagina)];
      if (!base) return erro("Página desconhecida.");
      const mes = mesValido(e.mes) && e.pagina !== "cadastros" && e.pagina !== "caixa" ? e.mes : null;
      const abrir = mes ? `${base}${base.includes("?") ? "&" : "?"}mes=${mes}` : base;
      return { conteudo: `Tela aberta: ${abrir}`, abrir };
    }
    default:
      return erro(`Ferramenta desconhecida: ${nome}`);
  }
}

function semId<T extends { id: unknown }>({ id, ...resto }: T) {
  void id;
  return resto;
}

function resumoLanc(l: { data: string; tipo: string; valor: number; descricao: string | null; status: string; categoria: string | null; fornecedor: string | null; canal: string | null; refs?: string | null }) {
  return { data: l.data, tipo: l.tipo, valor: l.valor, descricao: l.descricao, status: l.status, categoria: l.categoria,
    fornecedor: l.fornecedor, canal: l.canal, refs: l.refs ?? undefined };
}

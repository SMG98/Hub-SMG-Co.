import "server-only";
import { brl, mesAnterior, nomeMes } from "@/lib/formato";
import {
  entradasPorCanal, listarLancamentos, mesesComDados, opcoesDeFiltro, resumoPorMes, saidasPorCategoria, totais,
} from "@/modules/financeiro/consultas";
import { HORIZONTE, projecaoCaixa, somaDias } from "@/modules/financeiro/caixa";
import { hojeBR, painelRecorrencias } from "@/modules/financeiro/recorrencias";
import { resultadoReal, resultadosReais } from "@/modules/financeiro/resultado-real";
import * as ml from "@/modules/mercado-livre/consultas";

/**
 * Cérebro local do Jarvis: entende os pedidos em português com regras (palavras-chave,
 * sinônimos, meses e nomes dos cadastros com tolerância a erro de digitação/pronúncia).
 * Roda dentro do HUB, sem internet paga e sem custo por pergunta. Só consulta dados.
 */

/** Número em destaque mostrado em cartão na tela do assessor. */
export type Cartao = { rotulo: string; valor: string; detalhe?: string; tom?: "pos" | "neg" | "alerta" };
export type Resposta = { resposta: string; abrir?: string; cartoes?: Cartao[] };
type Turno = { de: "voce" | "jarvis"; texto: string };
type Loja = { id: string; nome: string };

// ---------------------------------------------------------------- Texto ---

export const normal = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9$ ]+/g, " ").replace(/\s+/g, " ").trim();

const tem = (t: string, ...palavras: string[]) => palavras.some((p) => new RegExp(`(^| )${p}( |$)`).test(t));

function distancia(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/** Palavras que não identificam um cadastro ("de", "custo"...). */
const VAZIAS = new Set(["de", "da", "do", "das", "dos", "e", "com", "para", "custo", "custos", "gastos", "outros", "utilizar", "ultra", "excecao", "site", "proprio", "nova"]);

/** Procura no pedido o cadastro citado (ex.: "noriva", "chat gpt", "marketing"), com tolerância a pequenos erros. */
function acharNome<T extends { nome: string }>(t: string, itens: T[]): T | null {
  const palavras = t.split(" ");
  let melhor: { item: T; nota: number } | null = null;
  for (const item of itens) {
    const n = normal(item.nome.split("|")[0]);
    if (!n) continue;
    let nota = 0;
    if (` ${t} `.includes(` ${n} `)) nota = 100 + n.length;
    else {
      const chaves = n.split(" ").filter((p) => p.length >= 3 && !VAZIAS.has(p));
      const achadas = chaves.filter((c) => palavras.some((p) => p === c || (c.length >= 5 && p.length >= 4 && distancia(p, c) <= (c.length >= 7 ? 2 : 1))));
      if (chaves.length && achadas.length === chaves.length) nota = 50 + achadas.join("").length;
      else if (achadas.length && achadas.some((a) => a.length >= 5)) nota = 20 + achadas.join("").length;
    }
    if (nota && (!melhor || nota > melhor.nota)) melhor = { item, nota };
  }
  return melhor?.item ?? null;
}

// ---------------------------------------------------------------- Datas ---

const MESES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const ABREV: Record<string, number> = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };

type Periodo = { mes?: string; dia?: string; todo?: boolean };

function lerPeriodo(t: string, hoje: string): Periodo {
  const mesHoje = hoje.slice(0, 7);
  if (tem(t, "hoje")) return { dia: hoje, mes: mesHoje };
  if (tem(t, "ontem")) {
    const d = new Date(`${hoje}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    const dia = d.toISOString().slice(0, 10);
    return { dia, mes: dia.slice(0, 7) };
  }
  if (/(desde o inicio|no total|de todos os tempos|periodo todo|todo o periodo|ate hoje no geral|historico todo)/.test(t)) return { todo: true };
  const ano = t.match(/\b(20\d{2})\b/)?.[1];
  for (const palavra of t.split(" ")) {
    let m = MESES.indexOf(palavra) + 1;
    if (!m && ABREV[palavra] && palavra !== "mar" && palavra !== "set") m = ABREV[palavra];
    if (!m) continue;
    const mm = String(m).padStart(2, "0");
    if (ano) return { mes: `${ano}-${mm}` };
    // Sem ano: o mais recente que já passou.
    const a = Number(mesHoje.slice(0, 4));
    return { mes: `${`${a}-${mm}` <= mesHoje ? a : a - 1}-${mm}` };
  }
  if (/(mes passado|ultimo mes|mes anterior)/.test(t)) return { mes: mesAnterior(mesHoje) };
  if (/(este mes|esse mes|neste mes|nesse mes|mes atual|deste mes|desse mes)/.test(t)) return { mes: mesHoje };
  return {};
}

// -------------------------------------------------------------- Intenções ---

type Intencao =
  | "ajuda" | "lucro" | "faturamento" | "gastos" | "categorias" | "fornecedores" | "recorrentes"
  | "pendentes" | "mercado_livre" | "mais_vendidos" | "canais" | "melhor_mes" | "pior_mes" | "comparar" | "resumo";

const REGRAS: [Intencao, RegExp][] = [
  ["mais_vendidos", /(mais vendid|campeao de venda|produto que mais vend|o que mais vend|top produto)/],
  ["melhor_mes", /(melhor mes|mes (que )?mais (lucr|vend|fatur))/],
  ["pior_mes", /(pior mes|mes (que )?menos (lucr|vend|fatur))/],
  ["comparar", /(compar|em relacao ao|versus|cresc|caiu|aumentou|diminuiu)/],
  ["recorrentes", /(recorrent|conta(s)? fixa|mensalidade|assinatura|parcela|vencimento|vence|boleto)/],
  ["pendentes", /(a pagar|pendent|em aberto|falta pagar|faltam pagar|devendo|tenho que pagar|preciso pagar)/],
  ["fornecedores", /(fornecedor|fornecedores|fabrica|paguei (para|pra|ao|a)|comprei de)/],
  ["categorias", /(categoria|onde (mais )?gastei|com o que (mais )?gastei|maior(es)? gasto|maior(es)? despesa)/],
  ["canais", /(canal|canais|por onde vendi|onde (mais )?vendi)/],
  ["lucro", /(lucro|lucrei|resultado|sobrou|margem|ganhei|saldo do mes|fechamento|fechou)/],
  ["gastos", /(gastei|gasto|gastos|saida|saidas|despesa|despesas|paguei|saiu|custou|custo)/],
  ["mercado_livre", /(mercado livre|\bml\b|pedido|pedidos|envio|envios)/],
  ["faturamento", /(fatur|vendi|vendas|venda|receita|entrou|entradas|entrada|ganho)/],
  ["ajuda", /(o que (voce|vc) (faz|sabe)|como (voce|vc) funciona|ajuda|o que (eu )?posso (perguntar|pedir)|quem e (voce|vc))/],
  ["resumo", /(resumo|como (esta|estao|foi|foram|anda|andam)|me (fala|conta|diz) (sobre|do|da|como)|panorama|situacao)/],
];

const PAGINAS: [RegExp, string][] = [
  [/(recorrent|conta(s)? fixa)/, "/lancamentos?aba=recorrentes"],
  [/(fluxo de caixa|\bcaixa\b|projec)/, "/caixa"],
  [/(relatorio)/, "/relatorios"],
  [/(lancamento)/, "/lancamentos"],
  [/(mes a mes|meses|mes por mes)/, "/meses"],
  [/(cadastro)/, "/cadastros"],
  [/(mercado livre|\bml\b)/, "/mercado-livre"],
  [/(inicio|painel|tela inicial|pagina inicial|home|comeco)/, "/"],
];

const QUER_VER = /(abr[aei]|abrir|mostr|exib|leva|ir (para|pra)|vai (para|pra)|quero ver|me apresent|apresent|navega|entra (em|no|na))/;

function intencaoDe(t: string): Intencao | null {
  for (const [i, r] of REGRAS) if (r.test(t)) return i;
  return null;
}

// ---------------------------------------------------------------- Frases ---

const pct = (v: number) => (v > 0 && v < 1 ? "menos de 1%" : `${v.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%`);
const variacao = (atual: number, ant: number) => {
  if (!ant) return "";
  const d = ((atual - ant) / Math.abs(ant)) * 100;
  return Math.abs(d) < 1 ? ", praticamente igual ao mês anterior" : `, ${pct(Math.abs(d))} ${d > 0 ? "acima" : "abaixo"} do mês anterior`;
};
const lista = (itens: string[]) => (itens.length <= 1 ? itens.join("") : `${itens.slice(0, -1).join(", ")} e ${itens.at(-1)}`);
const dataCurta = (d: string) => `${Number(d.slice(8, 10))}/${d.slice(5, 7)}`;
const comMes = (url: string, mes?: string) => (mes ? `${url}${url.includes("?") ? "&" : "?"}mes=${mes}` : url);

const EXEMPLOS = [
  "Qual foi o lucro de novembro?",
  "Quanto faturei este mês?",
  "Quanto gastei com marketing?",
  "Quanto paguei à Noriva em novembro?",
  "Quais contas fixas faltam pagar?",
  "Como estão as vendas do Mercado Livre hoje?",
  "Qual foi o melhor mês?",
  "Abra o relatório de outubro",
  "Como fica o caixa nos próximos 60 dias?",
];

export const AJUDA = `Posso te dizer faturamento, lucro, gastos por categoria ou fornecedor, contas a pagar, despesas recorrentes, vendas do Mercado Livre, comparar meses e prever o caixa dos próximos 90 dias. Também abro as telas. Experimente: "${EXEMPLOS[0]}", "${EXEMPLOS[3]}" ou "${EXEMPLOS[4]}"`;

const NAO_ENTENDI = `Não entendi bem esse pedido. Tente assim: "${EXEMPLOS[1]}", "${EXEMPLOS[2]}" ou "${EXEMPLOS[7]}".`;

// -------------------------------------------------------------- Principal ---

export async function responderLocal(loja: Loja, pergunta: string, historico: Turno[] = [], nome = ""): Promise<Resposta> {
  const vc = nome ? `, ${nome}` : "";
  const t = normal(pergunta);
  const hoje = hojeBR();
  const mesHoje = hoje.slice(0, 7);
  if (!t) return { resposta: NAO_ENTENDI };
  if (/^(obrigad|valeu|show|perfeito|otimo|beleza|tchau|ate mais)/.test(t)) return { resposta: `Por nada${vc}! É só chamar.` };
  if (BRIEFING.test(t)) return briefing(loja, nome);
  if (CAIXA.test(t) && !/(resultado|lucro|fatur|vendi\b|vendas no caixa)/.test(t)) return caixaFuturo(loja, t, QUER_VER.test(t));
  if (/^(oi|ola|e ai|tudo bem)( |$)/.test(t) && t.split(" ").length <= 4)
    return { resposta: `Olá${vc}! Em que posso ajudar?` };

  const [op, meses] = await Promise.all([opcoesDeFiltro(loja.id), mesesComDados(loja.id)]);
  let periodo = lerPeriodo(t, hoje);
  let intencao = intencaoDe(t);
  const quer = QUER_VER.test(t);

  // Cadastros citados no pedido.
  const recs = await painelRecorrencias(loja.id);
  const fornecedor = acharNome(t, op.fornecedores);
  const categoria = acharNome(t, op.categorias.filter((c) => normal(c.nome) !== "fornecedor"));
  const canal = acharNome(t, op.canais);
  const recorrente = acharNome(t, recs.itens.map((r) => ({ ...r, nome: r.descricao })));

  // Pedido de continuação ("e em outubro?"): usa o assunto da pergunta anterior.
  if (!intencao && !quer && !fornecedor && !categoria && !recorrente && t.split(" ").length <= 5 && (periodo.mes || periodo.dia || periodo.todo)) {
    const anteriores = historico.filter((h) => h.de === "voce").reverse().slice(0, 3);
    for (const anterior of anteriores) {
      const ta = normal(anterior.texto).replace(/\b(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|hoje|ontem|20\d\d|este mes|esse mes|mes passado|mes anterior|ultimo mes|desde o inicio)\b/g, " ");
      const r = await responderLocal(loja, `${ta} ${t}`);
      if (r.resposta !== NAO_ENTENDI) return r;
    }
  }

  // Só "abra a tela X".
  const pagina = PAGINAS.find(([r]) => r.test(t))?.[1];
  if (quer && pagina && (!intencao || /(relatorio|lancamento|cadastro|tela|pagina|mes a mes)/.test(t) || intencao === "mercado_livre" || intencao === "recorrentes")) {
    const abrir = pagina === "/cadastros" || pagina === "/" && !periodo.mes ? pagina : comMes(pagina, periodo.mes);
    const nomes: Record<string, string> = {
      "/": "o painel inicial", "/lancamentos": "os lançamentos", "/lancamentos?aba=recorrentes": "as despesas recorrentes",
      "/meses": "o mês a mês", "/caixa": "o fluxo de caixa", "/relatorios": "o relatório", "/cadastros": "os cadastros", "/mercado-livre": "as vendas do Mercado Livre",
    };
    return { resposta: `Pronto, abri ${nomes[pagina]}${periodo.mes && pagina !== "/cadastros" ? ` de ${nomeMes(periodo.mes)}` : ""}.`, abrir };
  }

  if (!intencao) {
    if (recorrente) intencao = "recorrentes";
    else if (fornecedor) intencao = "fornecedores";
    else if (categoria) intencao = "gastos";
    else if (canal) intencao = "faturamento";
  }
  if (intencao === "ajuda") return { resposta: AJUDA };
  if (!intencao) return { resposta: NAO_ENTENDI };

  // Sem mês: o atual; se ele ainda não tem dados, o mais recente com dados.
  const semMes = !periodo.mes && !periodo.dia && !periodo.todo;
  if (semMes) periodo = { mes: meses.includes(mesHoje) || !meses.length ? mesHoje : meses[0] };
  const mes = periodo.mes;
  const nm = mes ? nomeMes(mes) : "todo o período";
  const noMes = periodo.todo ? "desde o início" : `em ${nm}`;
  const avisoMes = semMes && mes !== mesHoje ? ` (${nomeMes(mesHoje)} ainda não tem lançamentos, então usei ${nm})` : "";
  const ver = (url: string) => (quer ? url : undefined);

  switch (intencao) {
    case "lucro": {
      const real = mes ? await resultadoReal(loja.id, mes) : null;
      if (real) {
        const margem = real.aprovadas ? (real.lucroReal / real.aprovadas) * 100 : 0;
        return {
          resposta: `O lucro real de ${nm} foi de ${brl(real.lucroReal)}, sobre ${brl(real.aprovadas)} em vendas aprovadas, uma margem de ${pct(margem)}. Antes do pró-labore, o lucro líquido foi de ${brl(real.lucroLiquido)}.${avisoMes}`,
          abrir: ver(comMes("/relatorios", mes)),
          cartoes: [
            { rotulo: `Lucro real · ${curto(mes)}`, valor: brl(real.lucroReal), detalhe: `Margem de ${pct(margem)}`, tom: real.lucroReal >= 0 ? "pos" : "neg" },
            { rotulo: "Vendas aprovadas", valor: brl(real.aprovadas) },
          ],
        };
      }
      const tot = await totais(loja.id, mes);
      if (!tot.qtd) return { resposta: `Ainda não há lançamentos ${noMes}.` };
      return {
        resposta: `${cap(nm)} ainda não foi fechado com o resultado real. Pelo caixa, entraram ${brl(tot.faturamento)} em vendas e saíram ${brl(tot.saidasPagas)}, um resultado de ${brl(tot.resultado)}.${avisoMes}`,
        abrir: ver(comMes("/relatorios", mes)),
        cartoes: cartoesCaixa(mes, tot),
      };
    }

    case "faturamento": {
      if (canal && !/(mercado livre|\bml\b)/.test(t)) return canalUnico();
      if (periodo.dia || (/(mercado livre|\bml\b)/.test(t))) return mercadoLivre();
      const [tot, ant, real, vml] = await Promise.all([
        totais(loja.id, mes), mes ? totais(loja.id, mesAnterior(mes)) : null,
        mes ? resultadoReal(loja.id, mes) : null, mes ? ml.resumo(loja.id, mes) : null,
      ]);
      if (!tot.qtd && !real && !vml?.pedidos) return { resposta: `Ainda não há vendas registradas ${noMes}.` };
      let r = `${cap(noMes)} entraram ${brl(tot.faturamento)} em vendas no caixa${ant ? variacao(tot.faturamento, ant.faturamento) : ""}.`;
      if (real) r += ` No fechamento real, as vendas aprovadas foram ${brl(real.aprovadas)}.`;
      if (vml?.pedidos) r += ` No Mercado Livre foram ${vml.pedidos} pedidos, somando ${brl(vml.bruto)}.`;
      const cartoes: Cartao[] = [{ rotulo: `Vendas · ${curto(mes)}`, valor: brl(tot.faturamento), detalhe: ant?.faturamento ? variacaoCurta(tot.faturamento, ant.faturamento) : undefined }];
      if (real) cartoes.push({ rotulo: "Vendas aprovadas", valor: brl(real.aprovadas) });
      if (vml?.pedidos) cartoes.push({ rotulo: "Mercado Livre", valor: brl(vml.bruto), detalhe: `${vml.pedidos} pedidos` });
      return { resposta: r + avisoMes, abrir: ver(comMes("/relatorios", mes)), cartoes };
    }

    case "gastos": {
      if (fornecedor && !categoria) return fornecedorUnico();
      if (recorrente && !categoria) return recorrenteUnica();
      if (categoria) {
        const cats = await saidasPorCategoria(loja.id, mes);
        const c = cats.find((x) => x.id === categoria.id);
        const total = cats.reduce((s, x) => s + x.total, 0);
        if (!c) return { resposta: `Não há saídas pagas em ${categoria.nome} ${noMes}.${avisoMes}` };
        return {
          resposta: `${cap(noMes)} você gastou ${brl(c.total)} com ${categoria.nome}, em ${c.qtd} ${c.qtd === 1 ? "pagamento" : "pagamentos"}. Isso é ${pct((c.total / total) * 100)} das saídas.${avisoMes}`,
          abrir: ver(comMes(`/lancamentos?categoria=${categoria.id}`, mes)),
        };
      }
      const [tot, cats] = await Promise.all([totais(loja.id, mes), saidasPorCategoria(loja.id, mes)]);
      if (!tot.saidasPagas) return { resposta: `Não há saídas pagas ${noMes}.` };
      const top = cats.slice(0, 3).map((c) => `${c.nome} com ${brl(c.total)}`);
      return {
        resposta: `${cap(noMes)} saíram ${brl(tot.saidasPagas)}. Os maiores gastos foram ${lista(top)}.${tot.aPagar ? ` Ainda há ${brl(tot.aPagar)} a pagar.` : ""}${avisoMes}`,
        abrir: ver(comMes("/lancamentos?tipo=saida", mes)),
        cartoes: [
          { rotulo: `Saídas · ${curto(mes)}`, valor: brl(tot.saidasPagas) },
          ...cats.slice(0, 3).map((c) => ({ rotulo: c.nome, valor: brl(c.total), detalhe: pct((c.total / tot.saidasPagas) * 100) })),
        ],
      };
    }

    case "categorias": {
      const cats = await saidasPorCategoria(loja.id, mes);
      if (!cats.length) return { resposta: `Não há saídas pagas ${noMes}.` };
      const total = cats.reduce((s, c) => s + c.total, 0);
      const top = cats.slice(0, 4).map((c) => `${c.nome}, ${brl(c.total)} (${pct((c.total / total) * 100)})`);
      return { resposta: `${cap(noMes)} o dinheiro foi mais para ${lista(top)}.${avisoMes}`, abrir: ver(comMes("/relatorios", mes)) };
    }

    case "fornecedores": {
      if (fornecedor) return fornecedorUnico();
      const lancs = await listarLancamentos(loja.id, { mes, tipo: "saida", status: "pago" });
      const soma = new Map<string, number>();
      for (const l of lancs) if (l.fornecedor) soma.set(l.fornecedor, (soma.get(l.fornecedor) ?? 0) + l.valor);
      const top = [...soma].sort((a, b) => b[1] - a[1]).slice(0, 4);
      if (!top.length) return { resposta: `Não há pagamentos a fornecedores ${noMes}.${avisoMes}` };
      const total = [...soma.values()].reduce((s, v) => s + v, 0);
      return {
        resposta: `${cap(noMes)} você pagou ${brl(total)} a fornecedores. ${top.length === 1 ? "O fornecedor foi" : "Os maiores foram"} ${lista(top.map(([n, v]) => `${n.split("|")[0].trim()} com ${brl(v)}`))}.${avisoMes}`,
        abrir: ver(comMes("/relatorios", mes)),
      };
    }

    case "recorrentes": {
      if (recorrente) return recorrenteUnica();
      const faltam = recs.itens.filter((r) => r.situacaoHoje === "falta" || r.situacaoHoje === "pendente");
      const atrasadas = recs.itens.filter((r) => !r.encerrada && r.atrasados.length);
      let r = `Você tem ${recs.qtdAtivas} despesas recorrentes ativas, somando ${brl(recs.custoMensal)} por mês.`;
      r += faltam.length
        ? ` Neste mês ainda faltam ${faltam.length}: ${lista(faltam.map((f) => `${f.descricao.split("|")[0].trim()}, ${brl(f.valor)}, vence dia ${Number(f.vencimentoHoje.slice(8))}`))}.`
        : " Todas as deste mês já foram lançadas.";
      if (atrasadas.length) r += ` Atenção: ${lista(atrasadas.map((a) => a.descricao.split("|")[0].trim()))} ${atrasadas.length === 1 ? "tem" : "têm"} mês anterior sem lançamento.`;
      return {
        resposta: r, abrir: ver("/lancamentos?aba=recorrentes"),
        cartoes: [
          { rotulo: "Contas fixas por mês", valor: brl(recs.custoMensal), detalhe: `${recs.qtdAtivas} ativas` },
          { rotulo: "Faltam neste mês", valor: String(faltam.length), detalhe: faltam.length ? brl(faltam.reduce((s, f) => s + f.valor, 0)) : "Tudo em dia", tom: faltam.length ? "alerta" : "pos" },
        ],
      };
    }

    case "pendentes": {
      if (recorrente) return recorrenteUnica();
      if (fornecedor) return fornecedorUnico();
      const mesP = periodo.todo ? undefined : mes;
      const pend = await listarLancamentos(loja.id, { mes: mesP, tipo: "saida", status: "pendente" });
      const faltam = recs.itens.filter((r) => r.situacaoHoje === "falta");
      const partes: string[] = [];
      if (pend.length) {
        const total = pend.reduce((s, l) => s + l.valor, 0);
        partes.push(`Há ${pend.length} ${pend.length === 1 ? "conta pendente" : "contas pendentes"} ${mesP ? `em ${nomeMes(mesP)}` : ""}, somando ${brl(total)}: ${lista(pend.slice(0, 4).map((l) => `${l.descricao ?? l.fornecedor ?? l.categoria ?? "sem descrição"} de ${brl(l.valor)}`))}.`);
      } else partes.push(`Não há contas pendentes lançadas${mesP ? ` em ${nomeMes(mesP)}` : ""}.`);
      if (faltam.length) partes.push(`Das recorrentes deste mês, faltam lançar ${lista(faltam.map((f) => `${f.descricao.split("|")[0].trim()} (${brl(f.valor)})`))}.`);
      return { resposta: partes.join(" ").replace(/ ,/g, ","), abrir: ver(comMes("/lancamentos?status=pendente", mesP)) };
    }

    case "mercado_livre":
      return mercadoLivre();

    case "mais_vendidos": {
      const conta = await ml.situacaoConta(loja.id);
      if (!conta) return { resposta: "O Mercado Livre ainda não está conectado ao HUB, então não tenho os produtos vendidos. Você conecta na tela Mercado Livre." };
      const top = await ml.maisVendidos(loja.id, mes ?? mesHoje, 3);
      if (!top.length) return { resposta: `Não encontrei vendas no Mercado Livre em ${nm}.` };
      return {
        resposta: `Os mais vendidos no Mercado Livre em ${nm} foram ${lista(top.map((p) => `${p.nome.slice(0, 60)}, ${p.qtd} ${p.qtd === 1 ? "unidade" : "unidades"}`))}.`,
        abrir: ver(comMes("/mercado-livre", mes)),
      };
    }

    case "canais":
      if (canal) return canalUnico();
      {
        const cans = await entradasPorCanal(loja.id, mes);
        if (!cans.length) return { resposta: `Não há vendas por canal ${noMes}.${avisoMes}` };
        const total = cans.reduce((s, c) => s + c.total, 0);
        return { resposta: `${cap(noMes)} as vendas entraram por ${lista(cans.slice(0, 4).map((c) => `${c.nome}, ${brl(c.total)} (${pct((c.total / total) * 100)})`))}.${avisoMes}`, abrir: ver(comMes("/relatorios", mes)) };
      }

    case "melhor_mes":
    case "pior_mes": {
      const [fin, reais] = await Promise.all([resumoPorMes(loja.id), resultadosReais(loja.id)]);
      if (!fin.length) return { resposta: "Ainda não há meses com lançamentos." };
      const melhor = intencao === "melhor_mes";
      const porVenda = /(vend|fatur)/.test(t);
      const ordem = fin.toSorted((a, b) => (porVenda ? b.faturamento - a.faturamento : b.resultado - a.resultado) * (melhor ? 1 : -1));
      const m = ordem[0];
      let r = porVenda
        ? `O ${melhor ? "melhor" : "pior"} mês em vendas no caixa foi ${nomeMes(m.mes)}, com ${brl(m.faturamento)}.`
        : `Pelo caixa, o ${melhor ? "melhor" : "pior"} mês foi ${nomeMes(m.mes)}, com resultado de ${brl(m.resultado)}.`;
      if (reais.length > 1 && !porVenda) {
        const rr = reais.toSorted((a, b) => (b.lucroReal - a.lucroReal) * (melhor ? 1 : -1))[0];
        r += ` Entre os meses fechados, o ${melhor ? "maior" : "menor"} lucro real foi em ${nomeMes(rr.mes)}: ${brl(rr.lucroReal)}.`;
      }
      return { resposta: r, abrir: ver("/meses") };
    }

    case "comparar": {
      const alvo = mes ?? mesHoje;
      const ant = mesAnterior(alvo);
      const [a, b, ra, rb] = await Promise.all([totais(loja.id, alvo), totais(loja.id, ant), resultadoReal(loja.id, alvo), resultadoReal(loja.id, ant)]);
      if (!a.qtd) return { resposta: `Ainda não há lançamentos em ${nomeMes(alvo)} para comparar.` };
      let r = `Em ${nomeMes(alvo)} as vendas no caixa foram ${brl(a.faturamento)}${variacao(a.faturamento, b.faturamento)}, e as saídas ${brl(a.saidasPagas)}${variacao(a.saidasPagas, b.saidasPagas)}.`;
      if (ra && rb) r += ` O lucro real foi ${brl(ra.lucroReal)}, contra ${brl(rb.lucroReal)} em ${nomeMes(ant)}.`;
      return { resposta: r, abrir: ver("/meses") };
    }

    case "resumo": {
      const [tot, real] = await Promise.all([totais(loja.id, mes), mes ? resultadoReal(loja.id, mes) : null]);
      if (!tot.qtd && !real) return { resposta: `Ainda não há dados ${noMes}.` };
      let r = `${cap(noMes)} entraram ${brl(tot.faturamento)} em vendas e saíram ${brl(tot.saidasPagas)}, resultado de caixa de ${brl(tot.resultado)}.`;
      if (real) r += ` O lucro real do mês foi ${brl(real.lucroReal)}.`;
      if (tot.aPagar) r += ` Ficam ${brl(tot.aPagar)} a pagar.`;
      const cartoes = cartoesCaixa(mes, tot);
      if (real) cartoes.push({ rotulo: "Lucro real", valor: brl(real.lucroReal), tom: real.lucroReal >= 0 ? "pos" : "neg" });
      return { resposta: r + avisoMes, abrir: ver(comMes("/relatorios", mes)), cartoes };
    }
  }

  // ---------------------------------------------------- respostas de um item ---

  async function fornecedorUnico(): Promise<Resposta> {
    const f = fornecedor!;
    const lancs = await listarLancamentos(loja.id, { mes: periodo.todo ? undefined : mes, fornecedorId: f.id, tipo: "saida" });
    const pagos = lancs.filter((l) => l.status === "pago");
    const nome = f.nome.split("|")[0].trim();
    if (!lancs.length) return { resposta: `Não há pagamentos para ${nome} ${noMes}.${avisoMes}` };
    const total = pagos.reduce((s, l) => s + l.valor, 0);
    const pend = lancs.filter((l) => l.status === "pendente").reduce((s, l) => s + l.valor, 0);
    const ultimo = pagos[0];
    return {
      resposta: `${cap(noMes)} você pagou ${brl(total)} para ${nome}, em ${pagos.length} ${pagos.length === 1 ? "pagamento" : "pagamentos"}.${ultimo ? ` O último foi em ${dataCurta(ultimo.data)}, de ${brl(ultimo.valor)}.` : ""}${pend ? ` Ainda há ${brl(pend)} pendente.` : ""}${avisoMes}`,
      abrir: ver(comMes(`/lancamentos?fornecedor=${f.id}`, periodo.todo ? undefined : mes)),
    };
  }

  async function recorrenteUnica(): Promise<Resposta> {
    const r = recs.itens.find((x) => x.id === (recorrente as { id: string }).id)!;
    const nome = r.descricao.split("|")[0].trim();
    const situacao: Record<string, string> = { pago: "já está paga", pendente: "está lançada, mas pendente", falta: "ainda não foi lançada", futuro: "ainda não começou" };
    let s = `${nome} custa ${brl(r.valor)} por mês e vence todo dia ${r.dia ?? 1}.`;
    if (r.situacaoHoje) s += ` Neste mês ela ${situacao[r.situacaoHoje]}.`;
    if (r.tipo === "parcelamento" && r.parcelas) s += ` É a parcela ${r.parcelaAtual} de ${r.parcelas}.`;
    s += ` Até agora você pagou ${brl(r.totalPago)} nela.`;
    if (r.encerrada) s += " Ela já está encerrada.";
    return { resposta: s, abrir: ver("/lancamentos?aba=recorrentes") };
  }

  async function canalUnico(): Promise<Resposta> {
    const c = canal!;
    const cans = await entradasPorCanal(loja.id, mes);
    const x = cans.find((i) => i.id === c.id);
    if (!x) return { resposta: `Não há vendas pelo ${c.nome} ${noMes}.${avisoMes}` };
    const total = cans.reduce((s, i) => s + i.total, 0);
    return { resposta: `${cap(noMes)} entraram ${brl(x.total)} pelo ${c.nome}, ${pct((x.total / total) * 100)} das vendas no caixa.${avisoMes}`, abrir: ver(comMes(`/lancamentos?canal=${c.id}`, mes)) };
  }

  /** Sem data citada, o Mercado Livre fala de hoje (é o que interessa no dia a dia). */
  async function mercadoLivre(): Promise<Resposta> {
    const conta = await ml.situacaoConta(loja.id);
    if (!conta) {
      if (canal && !periodo.dia) return canalUnico();
      return { resposta: "O Mercado Livre ainda não está conectado ao HUB. Você conecta na tela Mercado Livre e aí eu passo a ver os pedidos em tempo real.", abrir: ver("/mercado-livre") };
    }
    const alvo = periodo.dia ?? (semMes ? hoje : mes ?? hoje);
    const r = await ml.resumo(loja.id, alvo);
    const quando = alvo.length === 10 ? (alvo === hoje ? "Hoje" : `Em ${dataCurta(alvo)}`) : `Em ${nomeMes(alvo)}`;
    if (!r.pedidos) return { resposta: `${quando} ainda não há pedidos no Mercado Livre.`, abrir: ver("/mercado-livre") };
    return {
      resposta: `${quando} o Mercado Livre teve ${r.pedidos} ${r.pedidos === 1 ? "pedido" : "pedidos"}, ${r.unidades} ${r.unidades === 1 ? "unidade" : "unidades"}, somando ${brl(r.bruto)}. Depois de tarifas e frete, ficam ${brl(r.liquido)}. O ticket médio é ${brl(r.ticket)}.${r.cancelados ? ` Houve ${r.cancelados} ${r.cancelados === 1 ? "cancelamento" : "cancelamentos"}.` : ""}`,
      abrir: ver(comMes("/mercado-livre", alvo.length === 7 ? alvo : undefined)),
      cartoes: [
        { rotulo: `Mercado Livre · ${quando.replace(/^Em /, "")}`, valor: brl(r.bruto), detalhe: `${r.pedidos} pedidos · ${r.unidades} un.` },
        { rotulo: "Líquido", valor: brl(r.liquido), detalhe: `Ticket médio ${brl(r.ticket)}` },
      ],
    };
  }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "nov/26"; sem mês, "geral". */
const curto = (mes?: string) => (mes ? `${MESES[Number(mes.slice(5, 7)) - 1].slice(0, 3)}/${mes.slice(2, 4)}` : "geral");

const variacaoCurta = (atual: number, ant: number) => {
  const d = ((atual - ant) / Math.abs(ant)) * 100;
  return Math.abs(d) < 1 ? "igual ao mês anterior" : `${d > 0 ? "+" : "−"}${pct(Math.abs(d))} vs. mês anterior`;
};

function cartoesCaixa(mes: string | undefined, tot: { faturamento: number; saidasPagas: number; resultado: number }): Cartao[] {
  return [
    { rotulo: `Vendas · ${curto(mes)}`, valor: brl(tot.faturamento) },
    { rotulo: "Saídas pagas", valor: brl(tot.saidasPagas) },
    { rotulo: "Resultado de caixa", valor: brl(tot.resultado), tom: tot.resultado >= 0 ? "pos" : "neg" },
  ];
}

// --------------------------------------------------------------- Briefing ---

/** "Bom dia, Jarvis", "como estamos?", "o que tenho hoje?": resumo do dia. */
export const BRIEFING = /(^(bom dia|boa tarde|boa noite)( |$)|resumo do dia|briefing|como estamos|o que (eu )?tenho (pra|para) hoje|novidades|me atualiza|atualizacao do dia|como (esta|ta) o dia|status do dia)/;

function saudacaoDaHora() {
  const h = Number(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo", hour: "numeric", hourCycle: "h23" }));
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

/** Resumo do dia: Mercado Livre hoje, o mês até agora, contas e o último mês fechado. */
export async function briefing(loja: Loja, nome = ""): Promise<Resposta> {
  const hoje = hojeBR();
  const mes = hoje.slice(0, 7);
  const [conta, tot, recs, reais] = await Promise.all([
    ml.situacaoConta(loja.id), totais(loja.id, mes), painelRecorrencias(loja.id), resultadosReais(loja.id),
  ]);
  const vml = conta ? await ml.resumo(loja.id, hoje) : null;
  const faltam = recs.itens.filter((r) => r.situacaoHoje === "falta" || r.situacaoHoje === "pendente");
  const venceHoje = faltam.filter((f) => f.vencimentoHoje === hoje);
  const ultimo = reais.at(-1);

  const frases: string[] = [`${saudacaoDaHora()}${nome ? `, ${nome}` : ""}.`];
  const cartoes: Cartao[] = [];
  if (vml) {
    frases.push(vml.pedidos
      ? `Hoje o Mercado Livre já tem ${vml.pedidos} ${vml.pedidos === 1 ? "pedido" : "pedidos"}, somando ${brl(vml.bruto)}.`
      : "Ainda não entrou pedido no Mercado Livre hoje.");
    cartoes.push({ rotulo: "Mercado Livre hoje", valor: brl(vml.bruto), detalhe: `${vml.pedidos} pedidos · líquido ${brl(vml.liquido)}` });
  }
  if (tot.qtd) {
    frases.push(`Em ${nomeMes(mes)}, até agora, entraram ${brl(tot.faturamento)} e saíram ${brl(tot.saidasPagas)}.`);
    cartoes.push({ rotulo: `Vendas · ${curto(mes)}`, valor: brl(tot.faturamento) });
    cartoes.push({ rotulo: "Saídas pagas", valor: brl(tot.saidasPagas), detalhe: `Resultado ${brl(tot.resultado)}`, tom: tot.resultado >= 0 ? "pos" : "neg" });
  } else frases.push(`${cap(nomeMes(mes))} ainda não tem lançamentos.`);
  if (venceHoje.length) frases.push(`Vence hoje: ${lista(venceHoje.map((f) => `${f.descricao.split("|")[0].trim()}, ${brl(f.valor)}`))}.`);
  if (faltam.length) {
    const soma = faltam.reduce((s, f) => s + f.valor, 0);
    if (!venceHoje.length) frases.push(`Faltam ${faltam.length} ${faltam.length === 1 ? "conta fixa" : "contas fixas"} neste mês, somando ${brl(soma)}.`);
    cartoes.push({ rotulo: "Contas fixas a pagar", valor: brl(soma), detalhe: `${faltam.length} no mês${venceHoje.length ? ` · ${venceHoje.length} vence hoje` : ""}`, tom: "alerta" });
  } else {
    frases.push("As contas fixas do mês estão em dia.");
    cartoes.push({ rotulo: "Contas fixas", valor: "Em dia", tom: "pos" });
  }
  const cx = await projecaoCaixa(loja.id).catch(() => null);
  if (cx?.ritmo && cx.saldo.origem) {
    const em30 = cx.marcos[0];
    frases.push(cx.negativoEm
      ? `Atenção: no ritmo atual, o caixa fica negativo em ${dataCurta(cx.negativoEm)}.`
      : `Em 30 dias, o caixa deve estar em ${brl(em30.saldo)}.`);
    cartoes.push({ rotulo: "Caixa em 30 dias", valor: brl(em30.saldo), detalhe: `hoje ${brl(cx.saldo.hoje)}`, tom: cx.negativoEm ? "neg" : em30.saldo >= cx.saldo.hoje ? "pos" : "alerta" });
  }
  if (ultimo) {
    frases.push(`O último mês fechado, ${nomeMes(ultimo.mes)}, deu lucro real de ${brl(ultimo.lucroReal)}.`);
    cartoes.push({ rotulo: `Lucro real · ${curto(ultimo.mes)}`, valor: brl(ultimo.lucroReal), tom: ultimo.lucroReal >= 0 ? "pos" : "neg" });
  }
  frases.push("Em que posso ajudar?");
  return { resposta: frases.join(" "), cartoes };
}

// ---------------------------------------------------------- Caixa futuro ---

/** "Como fica o caixa?", "quanto vou ter daqui a 60 dias?", "fluxo de caixa". */
export const CAIXA = /(fluxo de caixa|\bcaixa\b|saldo (futuro|previsto|projetado|da conta|em conta|na conta|daqui|no fim|de hoje|hoje|atual)|projec|previsao|vai sobrar|quanto (vou|vamos) ter|dinheiro (em|na) conta|vai faltar dinheiro|(vai|vou) ficar negativo)/;

const NUMEROS: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3 };

/** Quantos dias para a frente o pedido quer (padrão 30, máximo 90). */
function diasPedidos(t: string, hoje: string) {
  const n = (v: string) => NUMEROS[v] ?? Number(v);
  const d = t.match(/(\d+|um|uma|dois|duas|tres) dias?/);
  if (d) return n(d[1]);
  const m = t.match(/(\d+|um|dois|tres) mes(es)?/);
  if (m) return n(m[1]) * 30;
  if (/(proximo mes|mes que vem)/.test(t)) return 30;
  if (/(fim do mes|final do mes)/.test(t)) {
    const [a, mm] = hoje.split("-").map(Number);
    return new Date(Date.UTC(a, mm, 0)).getUTCDate() - Number(hoje.slice(8, 10));
  }
  if (/(proxima semana|semana que vem)/.test(t)) return 7;
  if (/(trimestre|90)/.test(t)) return 90;
  return 30;
}

export async function caixaFuturo(loja: Loja, t: string, quer = false): Promise<Resposta> {
  const p = await projecaoCaixa(loja.id, /(mercado livre|vendas|\bml\b)/.test(t) ? "vendas" : undefined);
  const abrir = quer ? "/caixa" : undefined;
  if (!p.ritmo) return { resposta: "Ainda não tenho histórico suficiente para prever o caixa. Assim que houver lançamentos, eu calculo.", abrir: "/caixa" };
  const n = Math.min(HORIZONTE, Math.max(1, diasPedidos(t, p.hoje)));
  const dia = p.dias[n];
  const contas = p.contas.filter((c) => c.data <= dia.data);
  const somaContas = contas.reduce((s, c) => s + c.valor, 0);
  const menor = p.dias.slice(0, n + 1).reduce((m, d) => (d.saldo < m.saldo ? d : m));
  const quando = n === 1 ? "amanhã" : `em ${n} dias, dia ${dataCurta(dia.data)},`;

  const frases: string[] = [];
  if (p.saldo.origem) frases.push(`Hoje você tem cerca de ${brl(p.saldo.hoje)} na conta.`);
  else frases.push("Ainda não sei o saldo de hoje, então vou falar de quanto o caixa muda a partir de agora.");
  frases.push(`Mantendo o ritmo ${p.ritmo.base === "vendas" ? "das vendas do Mercado Livre" : "dos últimos 90 dias"}, ${quando} o caixa deve ${p.saldo.origem ? `estar em ${brl(dia.saldo)}` : `variar ${brl(dia.saldo)}`}${somaContas ? `, já descontando ${brl(somaContas)} de ${contas.length === 1 ? "uma conta" : `${contas.length} contas`} a pagar` : ""}.`);
  if (p.negativoEm && p.negativoEm <= dia.data) frases.push(`Atenção: ele fica negativo a partir de ${dataCurta(p.negativoEm)}.`);
  else if (menor.data !== p.hoje && menor.data !== dia.data) frases.push(`O momento mais apertado é dia ${dataCurta(menor.data)}, com ${brl(menor.saldo)}.`);
  frases.push(`No pior cenário, ${brl(dia.pessimista)}; no melhor, ${brl(dia.otimista)}.`);
  if (!p.saldo.origem) frases.push("Informe o saldo de hoje na tela Fluxo de caixa para eu ser mais preciso.");

  return {
    resposta: frases.join(" "),
    abrir: abrir ?? (p.saldo.origem ? undefined : "/caixa"),
    cartoes: [
      { rotulo: "Na conta hoje", valor: p.saldo.origem ? brl(p.saldo.hoje) : "Não informado", tom: p.saldo.origem ? undefined : "alerta" },
      { rotulo: `Em ${n} dias · ${dataCurta(dia.data)}`, valor: brl(dia.saldo), detalhe: `faixa ${brl(dia.pessimista)} a ${brl(dia.otimista)}`, tom: dia.saldo < 0 ? "neg" : dia.saldo >= p.saldo.hoje ? "pos" : "alerta" },
      { rotulo: "Contas no período", valor: brl(somaContas), detalhe: `${contas.length} a pagar até ${dataCurta(somaDias(p.hoje, n))}` },
    ],
  };
}

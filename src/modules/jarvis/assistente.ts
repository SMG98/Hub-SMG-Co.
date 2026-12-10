import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { nomeMes } from "@/lib/formato";
import { mesesComDados } from "@/modules/financeiro/consultas";
import { hojeBR } from "@/modules/financeiro/recorrencias";
import { resultadosReais } from "@/modules/financeiro/resultado-real";
import { FERRAMENTAS, executar } from "./ferramentas";

/** Modelo do Jarvis. Pode ser trocado no .env (JARVIS_MODELO) sem mexer no código. */
const MODELO = process.env.JARVIS_MODELO?.trim() || "claude-opus-5-5";
const MAX_RODADAS = 6;

const INSTRUCOES = `Você é o Jarvis, o assessor de voz do HUB da SMG & Co., o painel operacional e financeiro das lojas da empresa.
Quem fala com você é o dono ou alguém da equipe, normalmente por voz, e a sua resposta é lida em voz alta e mostrada na tela.

Como responder:
- Sempre em português do Brasil, com tom cordial, seguro e direto, como um assessor executivo de confiança.
- Respostas curtas para serem faladas: de 1 a 4 frases. Comece pelo número ou pela conclusão. Só faça listas se pedirem, e no máximo 5 itens em frases corridas.
- Sem markdown, sem asteriscos, sem tabelas e sem emojis.
- Valores em reais no formato R$ 1.234,56. Datas como "15 de novembro". Meses por extenso.
- Use só os números que as ferramentas devolverem. Nunca invente nem estime valores. Se não houver dado, diga isso com clareza e sugira onde ver.
- Quando a pergunta não disser o mês, use o mês atual; se ele ainda não tiver dados, use o mês mais recente com dados e diga qual foi.

Como os números do HUB funcionam:
- Lançamentos são o caixa: o que entrou e saiu da conta (inclui saques do Mercado Pago como entrada e pagamentos a fornecedores como saída). "Faturamento" no caixa é a soma das entradas que são venda; "resultado" de caixa é faturamento menos saídas pagas.
- O resultado real (por competência) existe só nos meses fechados: vendas aprovadas, custo dos produtos, tarifa, frete, imposto, Ads, despesas, custos fixos e pró-labore até o lucro real. Quando perguntarem de lucro, prefira o lucro real se o mês estiver fechado e deixe claro qual dos dois você está usando.
- As vendas do Mercado Livre vêm direto da API oficial e ficam separadas dos lançamentos.

Ferramentas:
- Use as ferramentas para buscar os dados antes de responder. Pode chamar várias de uma vez.
- Se pedirem para abrir, mostrar, ver ou ir para uma tela, chame abrir_pagina além de responder.
- Você só consulta. Não consegue criar, editar, pagar nem apagar nada. Se pedirem isso, explique gentilmente que a pessoa pode fazer pelo botão da própria tela (por exemplo, "Novo lançamento" em Lançamentos) e ofereça abrir a tela.
- Se a pergunta não tiver nada a ver com o HUB ou com a loja, responda brevemente e volte ao que você pode ajudar.`;

export type Turno = { de: "voce" | "jarvis"; texto: string };
export type Resposta = { resposta: string; abrir?: string };

export class ErroJarvis extends Error {}

let cliente: { chave: string; c: Anthropic } | null = null;
function clienteCom(chave: string) {
  if (cliente?.chave !== chave) cliente = { chave, c: new Anthropic({ apiKey: chave, timeout: 60_000, maxRetries: 2 }) };
  return cliente.c;
}

/** Dados do momento (data de hoje, meses com dados), numa parte separada para não estragar o cache das instruções. */
async function contexto(loja: { id: string; nome: string }) {
  const [meses, reais] = await Promise.all([mesesComDados(loja.id), resultadosReais(loja.id)]);
  const hoje = hojeBR();
  return `Loja: ${loja.nome}.
Hoje é ${hoje} (${nomeMes(hoje.slice(0, 7))}), horário de Brasília.
Meses com lançamentos: ${meses.join(", ") || "nenhum"}.
Meses com resultado real fechado: ${reais.map((r) => r.mes).join(", ") || "nenhum"}.`;
}

export async function perguntar(chave: string, loja: { id: string; nome: string }, pergunta: string, historico: Turno[]): Promise<Resposta> {
  const client = clienteCom(chave);
  const messages: Anthropic.Beta.BetaMessageParam[] = [];
  for (const t of historico) {
    const role = t.de === "voce" ? "user" : "assistant";
    // A conversa precisa começar pelo usuário e alternar os papéis.
    if (!messages.length && role === "assistant") continue;
    if (messages.at(-1)?.role === role) continue;
    messages.push({ role, content: t.texto });
  }
  if (messages.at(-1)?.role === "user") messages.pop();
  messages.push({ role: "user", content: pergunta });

  const system: Anthropic.Beta.BetaTextBlockParam[] = [
    { type: "text", text: INSTRUCOES, cache_control: { type: "ephemeral" } },
    { type: "text", text: await contexto(loja) },
  ];

  let abrir: string | undefined;
  for (let rodada = 0; rodada < MAX_RODADAS; rodada++) {
    let r: Anthropic.Beta.BetaMessage;
    try {
      r = await client.beta.messages.create({
        model: MODELO,
        max_tokens: 4000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low" },
        system,
        tools: FERRAMENTAS,
        messages,
      });
    } catch (e) {
      throw new ErroJarvis(mensagemDeErro(e));
    }

    if (r.stop_reason === "refusal") return { resposta: "Desculpe, não consigo ajudar com esse pedido.", abrir };

    const chamadas = r.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
    if (r.stop_reason !== "tool_use" || !chamadas.length) {
      const texto = r.content.filter((b) => b.type === "text").map((b) => b.text).join(" ").trim();
      return { resposta: texto || "Não encontrei uma resposta para isso.", abrir };
    }

    messages.push({ role: "assistant", content: r.content });
    const resultados = await Promise.all(chamadas.map(async (c): Promise<Anthropic.Beta.BetaToolResultBlockParam> => {
      try {
        const res = await executar(c.name, (c.input ?? {}) as Record<string, unknown>, loja.id);
        if (res.abrir) abrir = res.abrir;
        return { type: "tool_result", tool_use_id: c.id, content: res.conteudo, is_error: res.erro };
      } catch (e) {
        console.error("[jarvis] ferramenta", c.name, e);
        return { type: "tool_result", tool_use_id: c.id, content: "Erro ao consultar os dados.", is_error: true };
      }
    }));
    messages.push({ role: "user", content: resultados });
  }
  return { resposta: "Essa consulta ficou longa demais. Pode perguntar de um jeito mais direto?", abrir };
}

function mensagemDeErro(e: unknown) {
  console.error("[jarvis]", e);
  if (e instanceof Anthropic.AuthenticationError) return "A chave da Anthropic não foi aceita. Confira se colou a chave inteira.";
  if (e instanceof Anthropic.PermissionDeniedError) return "A chave da Anthropic não tem permissão para usar este modelo.";
  if (e instanceof Anthropic.RateLimitError) return "Muitas perguntas seguidas. Espere alguns segundos e tente de novo.";
  if (e instanceof Anthropic.BadRequestError && /credit|balance|billing/i.test(e.message))
    return "Os créditos da conta da Anthropic acabaram. Adicione créditos em platform.claude.com, em Billing.";
  if (e instanceof Anthropic.APIConnectionError) return "Não consegui falar com a Anthropic. Confira a internet.";
  if (e instanceof Anthropic.APIError) return `A Anthropic respondeu com erro (${e.status ?? "?"}). Tente de novo em instantes.`;
  return "Algo deu errado ao pensar na resposta. Tente de novo.";
}

/** Confere se a chave funciona (sem custo: só lista os modelos). */
export async function testarChave(chave: string) {
  try {
    await new Anthropic({ apiKey: chave, timeout: 15_000, maxRetries: 1 }).models.retrieve(MODELO);
    return null;
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return "Essa chave não foi aceita pela Anthropic. Copie de novo, inteira (começa com sk-ant-).";
    if (e instanceof Anthropic.NotFoundError || e instanceof Anthropic.PermissionDeniedError) return null;
    if (e instanceof Anthropic.APIConnectionError) return "Sem conexão com a Anthropic agora. Confira a internet e tente de novo.";
    return null;
  }
}

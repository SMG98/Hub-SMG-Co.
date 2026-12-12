import { NextResponse } from "next/server";
import { usuarioAtual } from "@/lib/auth/sessao";
import { lojaAtual } from "@/modules/financeiro/consultas";
import { perguntar, type Turno } from "@/modules/jarvis/assistente";
import { BRIEFING, briefing, normal, responderLocal } from "@/modules/jarvis/local";

/**
 * Uma pergunta ao Jarvis. Só consulta dados; nada é gravado.
 * Padrão: cérebro local, sem custo. Com ANTHROPIC_API_KEY no .env, usa o Claude (opcional, pago)
 * e volta para o local se ele falhar.
 */
export async function POST(req: Request) {
  await usuarioAtual();
  const corpo = (await req.json().catch(() => null)) as { pergunta?: unknown; historico?: unknown; nome?: unknown; briefing?: unknown } | null;
  const nome = typeof corpo?.nome === "string" ? corpo.nome.trim().slice(0, 30) : "";

  // Briefing do dia (ao abrir o assessor ou "Bom dia, Jarvis"): sempre local, sem custo.
  if (corpo?.briefing === true) {
    const loja = await lojaAtual();
    if (!loja) return NextResponse.json({ erro: "Nenhuma loja cadastrada." }, { status: 400 });
    return NextResponse.json(await briefing(loja, nome));
  }

  const pergunta = typeof corpo?.pergunta === "string" ? corpo.pergunta.trim().slice(0, 1000) : "";
  if (!pergunta) return NextResponse.json({ erro: "Não entendi a pergunta." }, { status: 400 });

  const historico: Turno[] = (Array.isArray(corpo?.historico) ? corpo.historico : [])
    .filter((t): t is Turno => (t?.de === "voce" || t?.de === "jarvis") && typeof t?.texto === "string")
    .slice(-8)
    .map((t) => ({ de: t.de, texto: t.texto.slice(0, 2000) }));

  const loja = await lojaAtual();
  if (!loja) return NextResponse.json({ erro: "Nenhuma loja cadastrada." }, { status: 400 });

  const chave = process.env.ANTHROPIC_API_KEY?.trim();
  if (chave && !BRIEFING.test(normal(pergunta))) {
    try {
      return NextResponse.json(await perguntar(chave, loja, pergunta, historico));
    } catch (e) {
      console.error("[jarvis] Claude indisponível, usando o modo local:", e instanceof Error ? e.message : e);
    }
  }
  try {
    return NextResponse.json(await responderLocal(loja, pergunta, historico, nome));
  } catch (e) {
    console.error("[jarvis]", e);
    return NextResponse.json({ erro: "Algo deu errado ao consultar os dados. Tente de novo." }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { usuarioAtual } from "@/lib/auth/sessao";
import { lojaAtual } from "@/modules/financeiro/consultas";
import { ErroJarvis, perguntar, type Turno } from "@/modules/jarvis/assistente";
import { chaveAnthropic } from "@/modules/jarvis/chave";

/** Quem pode colar ou trocar a chave da Anthropic. */
const PODE_CONFIGURAR = new Set(["proprietario", "admin"]);

/** Situação do Jarvis: já tem chave? este usuário pode configurar? */
export async function GET() {
  const usuario = await usuarioAtual();
  return NextResponse.json({ configurado: Boolean(await chaveAnthropic()), podeConfigurar: PODE_CONFIGURAR.has(usuario.papel) });
}

/** Uma pergunta ao Jarvis. Só consulta dados; nada é gravado. */
export async function POST(req: Request) {
  await usuarioAtual();
  const corpo = (await req.json().catch(() => null)) as { pergunta?: unknown; historico?: unknown } | null;
  const pergunta = typeof corpo?.pergunta === "string" ? corpo.pergunta.trim().slice(0, 1000) : "";
  if (!pergunta) return NextResponse.json({ erro: "Não entendi a pergunta." }, { status: 400 });

  const historico: Turno[] = (Array.isArray(corpo?.historico) ? corpo.historico : [])
    .filter((t): t is Turno => (t?.de === "voce" || t?.de === "jarvis") && typeof t?.texto === "string")
    .slice(-8)
    .map((t) => ({ de: t.de, texto: t.texto.slice(0, 2000) }));

  const [chave, loja] = await Promise.all([chaveAnthropic(), lojaAtual()]);
  if (!chave) return NextResponse.json({ erro: "O Jarvis ainda não tem a chave da Anthropic.", semChave: true }, { status: 400 });
  if (!loja) return NextResponse.json({ erro: "Nenhuma loja cadastrada." }, { status: 400 });

  try {
    return NextResponse.json(await perguntar(chave, loja, pergunta, historico));
  } catch (e) {
    const msg = e instanceof ErroJarvis ? e.message : "Algo deu errado. Tente de novo.";
    if (!(e instanceof ErroJarvis)) console.error("[jarvis]", e);
    return NextResponse.json({ erro: msg }, { status: 502 });
  }
}

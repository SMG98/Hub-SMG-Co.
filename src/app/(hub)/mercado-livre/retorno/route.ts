import { NextResponse, type NextRequest } from "next/server";
import { lojaAtual } from "@/modules/financeiro/consultas";
import { concluirComCodigo } from "@/modules/mercado-livre/autorizacao";

/**
 * Volta automática do Mercado Livre, para quando o HUB estiver num domínio https próprio
 * (ML_REDIRECT_URI=https://<domínio>/mercado-livre/retorno). No Mac, a pessoa cola o endereço.
 */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const loja = await lojaAtual();
  const volta = new URL("/mercado-livre", req.url);
  if (!code || !loja) return NextResponse.redirect(volta);
  try {
    await concluirComCodigo(loja.id, code, state);
  } catch (e) {
    volta.searchParams.set("erro", e instanceof Error ? e.message : String(e));
  }
  return NextResponse.redirect(volta);
}

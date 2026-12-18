import { NextResponse, type NextRequest } from "next/server";
import { lojaAtual } from "@/modules/financeiro/consultas";
import { conectar } from "@/modules/shopee/conta";

/**
 * Volta automática da Shopee, para quando o HUB estiver num domínio https próprio
 * (SHOPEE_REDIRECT_URI=https://<domínio>/shopee/retorno). No Mac, a pessoa cola o endereço.
 */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const shopId = req.nextUrl.searchParams.get("shop_id");
  const loja = await lojaAtual();
  const volta = new URL("/shopee", req.url);
  if (!code || !shopId || !loja) return NextResponse.redirect(volta);
  try {
    await conectar(loja.id, code, shopId);
  } catch (e) {
    volta.searchParams.set("erro", e instanceof Error ? e.message : String(e));
  }
  return NextResponse.redirect(volta);
}

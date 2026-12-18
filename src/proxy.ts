import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESSAO, OPCOES_COOKIE, assinarSessao, lerToken } from "@/lib/auth/token";

/** Renova o prazo de inatividade no máximo uma vez por minuto. */
const RENOVAR_APOS_SEG = 60;

/**
 * Requisições automáticas (sem o usuário mexer) não contam como uso,
 * senão a tela do Mercado Livre ou da Shopee aberta manteria o HUB logado para sempre.
 */
const AUTOMATICAS = new Set(["/mercado-livre/sincronizar", "/shopee/sincronizar"]);

/**
 * Checagem rápida: sem sessão válida, tudo vai para /login.
 * A conferência completa (usuário ativo no banco) é feita em usuarioAtual().
 */
export async function proxy(req: NextRequest) {
  const logado = await lerToken(req.cookies.get(COOKIE_SESSAO)?.value);
  const { pathname } = req.nextUrl;
  const naLogin = pathname === "/login";

  if (!logado && !naLogin) {
    const r = NextResponse.redirect(new URL("/login", req.url));
    r.cookies.delete(COOKIE_SESSAO);
    return r;
  }
  if (logado && naLogin) return NextResponse.redirect(new URL("/", req.url));

  const res = NextResponse.next();
  if (logado && !AUTOMATICAS.has(pathname) && Date.now() / 1000 - logado.emitidoEm > RENOVAR_APOS_SEG) {
    const { usuarioId, nome, papel } = logado;
    res.cookies.set(COOKIE_SESSAO, await assinarSessao({ usuarioId, nome, papel }), OPCOES_COOKIE);
  }
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icon.png|logo-smg.png|favicon.ico|voz/).*)"],
};

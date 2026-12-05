import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESSAO, lerToken } from "@/lib/auth/token";

/**
 * Checagem rápida: sem sessão válida, tudo vai para /login.
 * A conferência completa (usuário ativo no banco) é feita em usuarioAtual().
 */
export async function proxy(req: NextRequest) {
  const logado = await lerToken(req.cookies.get(COOKIE_SESSAO)?.value);
  const naLogin = req.nextUrl.pathname === "/login";

  if (!logado && !naLogin) return NextResponse.redirect(new URL("/login", req.url));
  if (logado && naLogin) return NextResponse.redirect(new URL("/", req.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icon.png|logo-smg.png|favicon.ico).*)"],
};

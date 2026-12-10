/**
 * Token de sessão (JWT assinado). Sem dependência do banco, para poder
 * ser lido também no proxy.
 */
import { SignJWT, jwtVerify } from "jose";

export const COOKIE_SESSAO = "hub_sessao";
/**
 * Sem uso por este tempo, o HUB pede login de novo. Cada página aberta
 * renova o prazo (ver proxy.ts). O cookie também some ao fechar o navegador.
 */
export const INATIVIDADE_MIN = 30;

/** Opções do cookie: sem maxAge/expires = cookie de sessão do navegador. */
export const OPCOES_COOKIE = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

export type Sessao = { usuarioId: string; nome: string; papel: string };

function chave() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET ausente ou curta (mínimo 32 caracteres)");
  return new TextEncoder().encode(s);
}

export async function assinarSessao(sessao: Sessao) {
  return new SignJWT(sessao)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${INATIVIDADE_MIN}m`)
    .sign(chave());
}

/** Sessão válida e, em `emitidoEm`, quando o token foi assinado (segundos). */
export async function lerToken(token: string | undefined): Promise<(Sessao & { emitidoEm: number }) | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, chave(), { algorithms: ["HS256"] });
    return {
      usuarioId: String(payload.usuarioId),
      nome: String(payload.nome),
      papel: String(payload.papel),
      emitidoEm: Number(payload.iat ?? 0),
    };
  } catch {
    return null;
  }
}

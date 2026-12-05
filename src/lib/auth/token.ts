/**
 * Token de sessão (JWT assinado). Sem dependência do banco, para poder
 * ser lido também no proxy.
 */
import { SignJWT, jwtVerify } from "jose";

export const COOKIE_SESSAO = "hub_sessao";
export const DURACAO_SESSAO_DIAS = 7;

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
    .setExpirationTime(`${DURACAO_SESSAO_DIAS}d`)
    .sign(chave());
}

export async function lerToken(token: string | undefined): Promise<Sessao | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, chave(), { algorithms: ["HS256"] });
    return { usuarioId: String(payload.usuarioId), nome: String(payload.nome), papel: String(payload.papel) };
  } catch {
    return null;
  }
}

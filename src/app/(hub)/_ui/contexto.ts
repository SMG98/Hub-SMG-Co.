import "server-only";
import { usuarioAtual } from "@/lib/auth/sessao";
import { lojaAtual } from "@/modules/financeiro/consultas";

/** Confere o login e devolve a loja que o HUB está mostrando. */
export async function contexto() {
  const usuario = await usuarioAtual();
  const loja = await lojaAtual();
  return { usuario, loja };
}

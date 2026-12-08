import { cookies } from "next/headers";
import { COOKIE_SESSAO, lerToken } from "@/lib/auth/token";
import { lojaAtual } from "@/modules/financeiro/consultas";
import { sincronizar } from "@/modules/mercado-livre/sincronizar";

/** Chamado pela tela a cada 30 segundos: traz do Mercado Livre o que mudou. */
export async function POST() {
  if (!(await lerToken((await cookies()).get(COOKIE_SESSAO)?.value))) {
    return Response.json({ erro: "Sessão expirada." }, { status: 401 });
  }
  const loja = await lojaAtual();
  if (!loja) return Response.json({ erro: "Sem loja." }, { status: 404 });
  return Response.json(await sincronizar(loja.id));
}

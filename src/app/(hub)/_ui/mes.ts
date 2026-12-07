import { mesValido } from "@/lib/formato";

/** Mês pedido na URL, se existir nos dados; senão o mês de hoje; senão o mais recente. */
export function escolherMes(pedido: unknown, meses: string[]) {
  if (mesValido(pedido) && meses.includes(pedido)) return pedido;
  const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }).slice(0, 7);
  return meses.includes(hoje) ? hoje : meses[0];
}

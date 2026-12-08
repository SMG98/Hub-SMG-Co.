import Link from "next/link";
import { brl } from "@/lib/formato";

export type ItemBarra = { nome: string; total: number; qtd: number; href?: string };

/** Ranking em barras horizontais (uma cor só: é tamanho, não identidade). */
export function Barras({ itens, cor = "saida", vazio = "Nada no período." }: {
  itens: ItemBarra[]; cor?: "entrada" | "saida"; vazio?: string;
}) {
  if (!itens.length) return <p className="text-sm text-nevoa/70">{vazio}</p>;
  const max = Math.max(...itens.map((i) => i.total));
  const soma = itens.reduce((s, i) => s + i.total, 0);
  return (
    <ul className="space-y-2.5">
      {itens.map((i) => {
        const conteudo = (
          <>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate">{i.nome}</span>
              <span className="shrink-0 tabular-nums">
                {brl(i.total)}
                <span className="ml-2 inline-block w-10 text-right text-xs text-nevoa/70">
                  {((i.total / soma) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%
                </span>
              </span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-marinho/60">
              <div className={`h-2 rounded-r-full ${cor === "entrada" ? "bg-entrada" : "bg-saida"} transition-opacity group-hover:opacity-80`}
                style={{ width: `${Math.max(1, (i.total / max) * 100)}%` }} />
            </div>
          </>
        );
        return (
          <li key={i.nome} title={`${i.nome}: ${brl(i.total)} em ${i.qtd} lançamento${i.qtd === 1 ? "" : "s"}`}>
            {i.href
              ? <Link href={i.href} className="group -mx-2 block rounded-lg px-2 py-1 hover:bg-marinho/50">{conteudo}</Link>
              : <div className="py-1">{conteudo}</div>}
          </li>
        );
      })}
    </ul>
  );
}

import Link from "next/link";
import { brl } from "@/lib/formato";

export type ItemBarra = { nome: string; total: number; qtd: number; href?: string; selo?: string; unidade?: string };

/** Ranking em barras horizontais (uma cor só: é tamanho, não identidade). */
export function Barras({ itens, cor = "saida", vazio = "Nada no período." }: {
  itens: ItemBarra[]; cor?: "entrada" | "saida"; vazio?: string;
}) {
  if (!itens.length) return <p className="text-sm text-nevoa/60">{vazio}</p>;
  const max = Math.max(...itens.map((i) => i.total));
  const soma = itens.reduce((s, i) => s + i.total, 0);
  const preenchimento = cor === "entrada"
    ? "bg-gradient-to-r from-entrada/50 to-entrada shadow-[0_0_14px_-2px_rgba(51,140,237,0.6)]"
    : "bg-gradient-to-r from-saida/50 to-saida shadow-[0_0_14px_-2px_rgba(231,102,36,0.55)]";
  return (
    <ul className="space-y-1">
      {itens.map((i, n) => {
        const conteudo = (
          <>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-baseline gap-3">
                <span className="w-5 shrink-0 text-[10px] tabular-nums text-nevoa/35">{String(n + 1).padStart(2, "0")}</span>
                <span className="truncate transition-colors group-hover:text-champanhe-claro">{i.nome}</span>
                {i.selo && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-entrada/30 bg-entrada/10 px-1.5 py-px text-[9px] font-semibold uppercase tracking-[0.15em] text-entrada">
                    <i className="pulso size-1 rounded-full bg-entrada" />{i.selo}
                  </span>
                )}
              </span>
              <span className="shrink-0 tabular-nums">
                {brl(i.total)}
                <span className="ml-2 inline-block w-10 text-right text-xs text-nevoa/50">
                  {((i.total / soma) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%
                </span>
              </span>
            </div>
            <div className="ml-8 mt-2 h-1.5 rounded-full bg-white/[0.04]">
              <div className={`barra-estica barra-brilho h-1.5 rounded-full ${preenchimento}`}
                style={{ width: `${Math.max(1, (i.total / max) * 100)}%`, animationDelay: `${250 + n * 70}ms` }} />
            </div>
          </>
        );
        return (
          <li key={i.nome} className="entra-suave" style={{ "--i": n } as React.CSSProperties}
            title={`${i.nome}: ${brl(i.total)} em ${i.qtd} ${i.unidade ?? "lançamento"}${i.qtd === 1 ? "" : "s"}`}>
            {i.href
              ? <Link href={i.href} className="group -mx-3 block rounded-xl px-3 py-2 transition-colors hover:bg-white/[0.03]">{conteudo}</Link>
              : <div className="group py-2">{conteudo}</div>}
          </li>
        );
      })}
    </ul>
  );
}

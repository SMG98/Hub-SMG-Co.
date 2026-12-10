import Link from "next/link";
import type { ReactNode } from "react";
import { IconeLista, IconeRepetir } from "../../_ui/icones";

/** Abas da tela Lançamentos: todos os lançamentos | despesas recorrentes. */
export function Abas({ atual, qtdRecorrentes }: { atual: "todos" | "recorrentes"; qtdRecorrentes?: number }) {
  return (
    <nav aria-label="Abas de lançamentos" className="entra mb-8 inline-flex gap-1 rounded-2xl bg-white/[0.025] p-1.5 ring-1 ring-white/[0.06] backdrop-blur" style={{ "--i": 0 } as React.CSSProperties}>
      <Aba href="/lancamentos" ativa={atual === "todos"} icone={<IconeLista tamanho={16} />}>Todos os lançamentos</Aba>
      <Aba href="/lancamentos?aba=recorrentes" ativa={atual === "recorrentes"} icone={<IconeRepetir tamanho={16} />}>
        Despesas recorrentes
        {qtdRecorrentes !== undefined && (
          <span className="ml-1 rounded-full bg-champanhe/15 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-champanhe-claro ring-1 ring-champanhe/25">
            {qtdRecorrentes}
          </span>
        )}
      </Aba>
    </nav>
  );
}

function Aba({ href, ativa, icone, children }: { href: string; ativa: boolean; icone: ReactNode; children: ReactNode }) {
  return (
    <Link href={href} aria-current={ativa ? "page" : undefined} className="nav-item isolate px-4! py-2.5!">
      {ativa ? <span className="nav-pilula" /> : <span className="fundo-hover" />}
      <span className="icone">{icone}</span>
      {children}
    </Link>
  );
}

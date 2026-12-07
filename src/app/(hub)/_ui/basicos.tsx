import type { ReactNode } from "react";
import { brl } from "@/lib/formato";

/** Caixa padrão das seções do HUB. */
export function Cartao({ titulo, acao, children, className = "" }: {
  titulo?: ReactNode; acao?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section className={`rounded-2xl border border-marinho-borda bg-marinho-claro/70 p-5 backdrop-blur ${className}`}>
      {(titulo || acao) && (
        <div className="mb-4 flex items-baseline justify-between gap-4">
          {titulo && <h2 className="text-sm font-semibold uppercase tracking-wider text-nevoa">{titulo}</h2>}
          {acao}
        </div>
      )}
      {children}
    </section>
  );
}

/** Número de destaque (faturamento, resultado...). */
export function Indicador({ rotulo, valor, detalhe, negativo }: {
  rotulo: string; valor: number; detalhe?: ReactNode; negativo?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-marinho-borda bg-marinho-claro/70 p-5 backdrop-blur">
      <p className="text-xs uppercase tracking-wider text-nevoa/80">{rotulo}</p>
      <p className={`mt-2 text-2xl font-semibold tabular-nums ${negativo ? "text-[#f18a59]" : ""}`}>{brl(valor)}</p>
      {detalhe && <p className="mt-1 text-xs text-nevoa/70">{detalhe}</p>}
    </div>
  );
}

/** "▲ 12% vs. jun/26" comparando com o mês anterior. */
export function Variacao({ atual, anterior, rotulo }: { atual: number; anterior: number; rotulo: string }) {
  if (!anterior) return <>sem comparação com {rotulo}</>;
  const pct = ((atual - anterior) / Math.abs(anterior)) * 100;
  const seta = pct > 0 ? "▲" : pct < 0 ? "▼" : "=";
  return <>{seta} {Math.abs(pct).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}% vs. {rotulo}</>;
}

/** Título da página. */
export function Titulo({ titulo, sub, children }: { titulo: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold">{titulo}</h1>
        {sub && <p className="mt-1 text-sm text-nevoa/80">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

export function SemLoja() {
  return (
    <Cartao>
      <p className="font-medium">Ainda não há dados de nenhuma loja no banco.</p>
      <p className="mt-2 text-sm text-nevoa/80">
        No Terminal, dentro da pasta do HUB, rode <code className="rounded bg-marinho px-1.5 py-0.5">npm run db:seed</code> e recarregue a página.
      </p>
    </Cartao>
  );
}

export function Carregando({ altura = "h-64" }: { altura?: string }) {
  return <div className={`${altura} animate-pulse rounded-2xl border border-marinho-borda bg-marinho-claro/40`} />;
}

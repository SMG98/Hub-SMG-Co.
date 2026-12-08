import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { IconeSeta } from "../../_ui/icones";
import { Contador } from "./contador";

/** Atraso da animação de entrada (0, 1, 2...: cada um entra um pouco depois). */
export const ordem = (i: number) => ({ "--i": i }) as CSSProperties;

/** Caixa padrão das seções do HUB. */
export function Cartao({ titulo, sub, acao, icone, children, className = "", i = 0, elevavel = false }: {
  titulo?: ReactNode; sub?: ReactNode; acao?: ReactNode; icone?: ReactNode; children: ReactNode;
  className?: string; i?: number; elevavel?: boolean;
}) {
  return (
    <section className={`cartao entra p-6 ${elevavel ? "cartao-elevavel" : ""} ${className}`} style={ordem(i)}>
      {(titulo || acao) && (
        <div className="mb-5 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            {icone && (
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.04] text-champanhe ring-1 ring-white/[0.06]">
                {icone}
              </span>
            )}
            <div>
              {titulo && <h2 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-nevoa/80">{titulo}</h2>}
              {sub && <p className="mt-0.5 text-xs text-nevoa/50">{sub}</p>}
            </div>
          </div>
          {acao}
        </div>
      )}
      {children}
    </section>
  );
}

/** "Ver todas →" com sublinhado e seta animados. */
export function LinkSeta({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="link-seta shrink-0">
      {children}
      <IconeSeta tamanho={13} className="seta" />
    </Link>
  );
}

/** Número de destaque (faturamento, resultado...). */
export function Indicador({ rotulo, valor, detalhe, negativo, icone, i = 0, formato = "brl" }: {
  rotulo: string; valor: number; detalhe?: ReactNode; negativo?: boolean; icone?: ReactNode; i?: number;
  formato?: "brl" | "inteiro";
}) {
  return (
    <div className="cartao cartao-elevavel entra flex flex-col p-5" style={ordem(i)}>
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-nevoa/60">{rotulo}</p>
        {icone && <span className="text-nevoa/40">{icone}</span>}
      </div>
      <p className={`mt-5 text-[1.65rem] font-semibold leading-none tracking-tight ${negativo ? "text-negativo" : ""}`}>
        <Contador valor={valor} formato={formato} atraso={250 + i * 70} />
      </p>
      {detalhe && <div className="mt-auto pt-4 text-xs text-nevoa/60">{detalhe}</div>}
    </div>
  );
}

/** Selo "▲ 12% vs. jun/26" comparando com o mês anterior. */
export function Variacao({ atual, anterior, rotulo }: { atual: number; anterior: number; rotulo: string }) {
  if (!anterior) return <span className="text-nevoa/50">sem comparação com {rotulo}</span>;
  const pct = ((atual - anterior) / Math.abs(anterior)) * 100;
  const seta = pct > 0 ? "▲" : pct < 0 ? "▼" : "=";
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className="rounded-full bg-white/[0.05] px-2 py-0.5 font-medium text-creme/90 ring-1 ring-white/[0.06]">
        {seta} {Math.abs(pct).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%
      </span>
      <span className="text-nevoa/50">vs. {rotulo}</span>
    </span>
  );
}

/** Cabeçalho da página: sobretítulo dourado, título grande em serifa e linha fina. */
export function Titulo({ titulo, destaque, sobretitulo, sub, children }: {
  titulo: string; destaque?: string; sobretitulo?: ReactNode; sub?: ReactNode; children?: ReactNode;
}) {
  return (
    <header className="mb-10">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          {sobretitulo && (
            <p className="entra mb-3 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.3em] text-champanhe">
              <span className="h-px w-6 bg-champanhe/60" />{sobretitulo}
            </p>
          )}
          <h1 className="overflow-hidden pb-1 font-display text-5xl leading-[1.05] tracking-tight sm:text-6xl">
            <span className="titulo-revela">
              {titulo}{destaque && <> <em className="texto-dourado pr-1">{destaque}</em></>}
            </span>
          </h1>
          {sub && <p className="entra mt-3 max-w-2xl text-sm text-nevoa/70" style={ordem(2)}>{sub}</p>}
        </div>
        {children && <div className="entra" style={ordem(2)}>{children}</div>}
      </div>
      <div className="fio-dourado fio-cresce mt-8" />
    </header>
  );
}

export function SemLoja() {
  return (
    <Cartao>
      <p className="font-display text-2xl">Ainda não há dados de nenhuma loja no banco.</p>
      <p className="mt-2 text-sm text-nevoa/80">
        No Terminal, dentro da pasta do HUB, rode <code className="rounded bg-abismo px-1.5 py-0.5 text-champanhe">npm run db:seed</code> e recarregue a página.
      </p>
    </Cartao>
  );
}

export function Carregando({ altura = "h-64", className = "" }: { altura?: string; className?: string }) {
  return <div className={`esqueleto ${altura} ${className}`} />;
}

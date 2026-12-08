"use client";

import { useId, useState } from "react";
import { brl, brlCompacto } from "@/lib/formato";

export type PontoMensal = {
  mes: string;
  rotulo: string;
  faturamento: number;
  saidas: number;
  resultado: number;
};

const M = { top: 12, right: 8, bottom: 26, left: 64 };

/** Passo "redondo" para o eixo (1, 2, 2,5 ou 5 × 10^n). */
function passo(max: number, linhas = 4) {
  const bruto = max / linhas;
  const p = 10 ** Math.floor(Math.log10(bruto || 1));
  return [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= bruto) ?? bruto;
}

/** Barra com o topo arredondado (4px) e a base reta, apoiada no eixo. */
function barra(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/** Faturamento × saídas pagas por mês, com detalhe ao passar o mouse. */
export function GraficoMensal({ dados, mesDestaque, largura = 640, altura = 240 }: {
  dados: PontoMensal[]; mesDestaque?: string;
  /** Tamanho do desenho; use mais largura em cartões largos para o texto não crescer. */
  largura?: number; altura?: number;
}) {
  const W = largura;
  const H = altura;
  const [ativo, setAtivo] = useState<number | null>(null);
  const id = useId().replace(/:/g, "");
  const max = Math.max(1, ...dados.flatMap((d) => [d.faturamento, d.saidas]));
  const step = passo(max);
  const topo = Math.ceil(max / step) * step;
  const iw = W - M.left - M.right;
  const ih = H - M.top - M.bottom;
  const y = (v: number) => M.top + ih - (v / topo) * ih;
  const col = iw / Math.max(1, dados.length);
  const bw = Math.min(28, (col - 16) / 2);
  const ticks = Array.from({ length: Math.round(topo / step) + 1 }, (_, i) => i * step);
  const d = ativo === null ? null : dados[ativo];

  return (
    <div className="relative">
      <div className="mb-4 flex gap-2 text-xs text-nevoa">
        <span className="flex items-center gap-2 rounded-full bg-white/[0.03] px-3 py-1 ring-1 ring-white/[0.06]"><i className="size-2 rounded-full bg-entrada shadow-[0_0_8px_#338ced]" />Faturamento</span>
        <span className="flex items-center gap-2 rounded-full bg-white/[0.03] px-3 py-1 ring-1 ring-white/[0.06]"><i className="size-2 rounded-full bg-saida shadow-[0_0_8px_#e76624]" />Saídas pagas</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img"
        aria-label="Faturamento e saídas pagas por mês" onMouseLeave={() => setAtivo(null)}>
        <defs>
          <linearGradient id={`fat-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5aa6f5" /><stop offset="100%" stopColor="#338ced" stopOpacity="0.55" />
          </linearGradient>
          <linearGradient id={`sai-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f08a52" /><stop offset="100%" stopColor="#e76624" stopOpacity="0.55" />
          </linearGradient>
          <linearGradient id={`foco-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#d8bd8a" stopOpacity="0.12" /><stop offset="100%" stopColor="#d8bd8a" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={W - M.right} y1={y(t)} y2={y(t)}
              stroke="currentColor" strokeDasharray={t === 0 ? undefined : "2 6"}
              className={t === 0 ? "text-nevoa/30" : "text-nevoa/15"} />
            <text x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-nevoa/50 text-[11px] tabular-nums">
              {brlCompacto(t)}
            </text>
          </g>
        ))}
        {dados.map((p, i) => {
          const cx = M.left + col * i + col / 2;
          const xs = [cx - bw - 1, cx + 1];
          const destaque = ativo === i || (ativo === null && p.mes === mesDestaque);
          return (
            <g key={p.mes} onMouseEnter={() => setAtivo(i)}>
              {destaque && <rect x={M.left + col * i + 2} y={M.top} width={col - 4} height={ih} rx={8} fill={`url(#foco-${id})`}
                stroke="#d8bd8a" strokeOpacity={0.18} />}
              {p.faturamento > 0 && <path d={barra(xs[0], y(p.faturamento), bw, y(0) - y(p.faturamento))} fill={`url(#fat-${id})`}
                className="barra-sobe" style={{ animationDelay: `${200 + i * 80}ms` }} />}
              {p.saidas > 0 && <path d={barra(xs[1], y(p.saidas), bw, y(0) - y(p.saidas))} fill={`url(#sai-${id})`}
                className="barra-sobe" style={{ animationDelay: `${260 + i * 80}ms` }} />}
              <text x={cx} y={H - 8} textAnchor="middle"
                className={`text-[11px] transition-colors ${destaque ? "fill-champanhe-claro font-medium" : "fill-nevoa/50"}`}>{p.rotulo}</text>
              {/* Área de hover maior que as barras */}
              <rect x={M.left + col * i} y={M.top} width={col} height={ih + M.bottom} fill="transparent" />
            </g>
          );
        })}
      </svg>
      {d && ativo !== null && (
        <div className="pointer-events-none absolute top-10 z-10 w-56 -translate-x-1/2 rounded-xl border border-champanhe/20 bg-abismo/90 px-4 py-3 text-xs shadow-[0_20px_50px_-10px_rgba(0,0,0,0.8)] backdrop-blur-xl transition-[left] duration-300 ease-out"
          style={{ left: `${((M.left + col * ativo + col / 2) / W) * 100}%` }}>
          <p className="mb-2 font-display text-base text-champanhe-claro">{d.rotulo}</p>
          <p className="flex justify-between gap-3 text-nevoa"><span className="flex items-center gap-1.5"><i className="size-2 rounded-sm bg-entrada" />Faturamento</span><span className="tabular-nums text-creme">{brl(d.faturamento)}</span></p>
          <p className="flex justify-between gap-3 text-nevoa"><span className="flex items-center gap-1.5"><i className="size-2 rounded-sm bg-saida" />Saídas pagas</span><span className="tabular-nums text-creme">{brl(d.saidas)}</span></p>
          <p className="mt-1 flex justify-between gap-3 border-t border-white/10 pt-1.5 text-nevoa"><span>Resultado</span><span className="tabular-nums text-creme">{brl(d.resultado)}</span></p>
        </div>
      )}
    </div>
  );
}

"use client";

import { useId, useState } from "react";
import { brl, brlCompacto } from "@/lib/formato";

type Dia = { dia: number; entradas: number; saidas: number };

const M = { top: 12, right: 12, bottom: 26, left: 64 };
const W = 1000;
const H = 260;

function passo(max: number, linhas = 4) {
  const bruto = max / linhas;
  const p = 10 ** Math.floor(Math.log10(bruto || 1));
  return [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= bruto) ?? bruto;
}

/** Entradas e saídas pagas acumuladas ao longo do mês, com o saldo do dia ao passar o mouse. */
export function GraficoFluxo({ dias, rotuloMes }: { dias: Dia[]; rotuloMes: string }) {
  const id = useId().replace(/:/g, "");
  const [ativo, setAtivo] = useState<number | null>(null);

  const acum: { dia: number; e: number; s: number; de: number; ds: number }[] = [];
  for (const d of dias) {
    const antes = acum.at(-1);
    acum.push({ dia: d.dia, e: (antes?.e ?? 0) + d.entradas, s: (antes?.s ?? 0) + d.saidas, de: d.entradas, ds: d.saidas });
  }
  const max = Math.max(1, acum.at(-1)?.e ?? 0, acum.at(-1)?.s ?? 0);
  const step = passo(max);
  const topo = Math.ceil(max / step) * step;
  const iw = W - M.left - M.right;
  const ih = H - M.top - M.bottom;
  const x = (i: number) => M.left + (acum.length > 1 ? (i / (acum.length - 1)) * iw : iw / 2);
  const y = (v: number) => M.top + ih - (v / topo) * ih;
  const linha = (k: "e" | "s") => acum.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join("");
  const area = (k: "e" | "s") => `${linha(k)}L${x(acum.length - 1)},${y(0)}L${x(0)},${y(0)}Z`;
  const ticks = Array.from({ length: Math.round(topo / step) + 1 }, (_, i) => i * step);
  const p = ativo === null ? null : acum[ativo];

  return (
    <div className="relative">
      <div className="mb-4 flex flex-wrap gap-2 text-xs text-nevoa">
        <span className="flex items-center gap-2 rounded-full bg-white/[0.03] px-3 py-1 ring-1 ring-white/[0.06]"><i className="size-2 rounded-full bg-entrada shadow-[0_0_8px_#338ced]" />Entradas acumuladas</span>
        <span className="flex items-center gap-2 rounded-full bg-white/[0.03] px-3 py-1 ring-1 ring-white/[0.06]"><i className="size-2 rounded-full bg-saida shadow-[0_0_8px_#e76624]" />Saídas pagas acumuladas</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Entradas e saídas acumuladas em ${rotuloMes}`}
        onMouseLeave={() => setAtivo(null)}
        onMouseMove={(ev) => {
          const r = ev.currentTarget.getBoundingClientRect();
          const px = ((ev.clientX - r.left) / r.width) * W;
          const i = Math.round(((px - M.left) / iw) * (acum.length - 1));
          setAtivo(Math.min(acum.length - 1, Math.max(0, i)));
        }}>
        <defs>
          <linearGradient id={`ae-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#338ced" stopOpacity="0.28" /><stop offset="100%" stopColor="#338ced" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`as-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e76624" stopOpacity="0.22" /><stop offset="100%" stopColor="#e76624" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={W - M.right} y1={y(t)} y2={y(t)} stroke="currentColor"
              strokeDasharray={t === 0 ? undefined : "2 6"} className={t === 0 ? "text-nevoa/30" : "text-nevoa/15"} />
            <text x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-nevoa/50 text-[11px] tabular-nums">{brlCompacto(t)}</text>
          </g>
        ))}
        {acum.filter((d) => d.dia === 1 || d.dia % 5 === 0).map((d) => (
          <text key={d.dia} x={x(d.dia - 1)} y={H - 8} textAnchor="middle" className="fill-nevoa/50 text-[11px] tabular-nums">{d.dia}</text>
        ))}
        <path d={area("e")} fill={`url(#ae-${id})`} className="area-aparece" />
        <path d={area("s")} fill={`url(#as-${id})`} className="area-aparece" />
        <path d={linha("e")} fill="none" stroke="#338ced" strokeWidth={2.5} strokeLinejoin="round" pathLength={1} className="traco-desenha" />
        <path d={linha("s")} fill="none" stroke="#e76624" strokeWidth={2.5} strokeLinejoin="round" pathLength={1} className="traco-desenha" style={{ animationDelay: "600ms" }} />
        {p && ativo !== null && (
          <g>
            <line x1={x(ativo)} x2={x(ativo)} y1={M.top} y2={M.top + ih} stroke="#d8bd8a" strokeOpacity={0.35} strokeDasharray="3 4" />
            <circle cx={x(ativo)} cy={y(p.e)} r={5} fill="#338ced" stroke="#04080d" strokeWidth={2} />
            <circle cx={x(ativo)} cy={y(p.s)} r={5} fill="#e76624" stroke="#04080d" strokeWidth={2} />
          </g>
        )}
      </svg>
      {p && ativo !== null && (
        <div className="pointer-events-none absolute top-10 z-10 w-60 -translate-x-1/2 rounded-xl border border-champanhe/20 bg-abismo/90 px-4 py-3 text-xs shadow-[0_20px_50px_-10px_rgba(0,0,0,0.8)] backdrop-blur-xl"
          style={{ left: `${Math.min(85, Math.max(15, (x(ativo) / W) * 100))}%` }}>
          <p className="mb-2 font-display text-base text-champanhe-claro">Dia {p.dia}</p>
          <p className="flex justify-between gap-3 text-nevoa"><span>Entrou no dia</span><span className="tabular-nums text-creme">{brl(p.de)}</span></p>
          <p className="flex justify-between gap-3 text-nevoa"><span>Saiu no dia</span><span className="tabular-nums text-creme">{brl(p.ds)}</span></p>
          <p className="mt-1 flex justify-between gap-3 border-t border-white/10 pt-1.5 text-nevoa"><span>Saldo até o dia</span>
            <span className={`tabular-nums ${p.e - p.s < 0 ? "text-negativo" : "text-creme"}`}>{brl(p.e - p.s)}</span></p>
        </div>
      )}
    </div>
  );
}

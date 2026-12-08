"use client";

import { useId, useState } from "react";
import { brl, brlCompacto } from "@/lib/formato";

const M = { top: 12, right: 8, bottom: 26, left: 58 };

function passo(max: number, linhas = 4) {
  const bruto = max / linhas;
  const p = 10 ** Math.floor(Math.log10(bruto || 1));
  return [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= bruto) ?? bruto;
}

/** Vendas de cada dia do mês (barras), com o dia de hoje em dourado. */
export function GraficoDiario({ mes, dias, hoje, largura = 760, altura = 230 }: {
  mes: string; dias: { dia: string; bruto: number; pedidos: number }[]; hoje: string; largura?: number; altura?: number;
}) {
  const [a, m] = mes.split("-").map(Number);
  const total = new Date(a, m, 0).getDate();
  const porDia = new Map(dias.map((d) => [d.dia, d]));
  const serie = Array.from({ length: total }, (_, i) => {
    const dia = `${mes}-${String(i + 1).padStart(2, "0")}`;
    return { dia, n: i + 1, bruto: porDia.get(dia)?.bruto ?? 0, pedidos: porDia.get(dia)?.pedidos ?? 0 };
  });
  const [ativo, setAtivo] = useState<number | null>(null);
  const id = useId().replace(/:/g, "");
  const W = largura, H = altura;
  const max = Math.max(1, ...serie.map((d) => d.bruto));
  const step = passo(max);
  const topo = Math.ceil(max / step) * step;
  const iw = W - M.left - M.right, ih = H - M.top - M.bottom;
  const y = (v: number) => M.top + ih - (v / topo) * ih;
  const col = iw / total;
  const bw = Math.max(3, col - 6);
  const ticks = Array.from({ length: Math.round(topo / step) + 1 }, (_, i) => i * step);
  const d = ativo === null ? null : serie[ativo];

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Vendas por dia" onMouseLeave={() => setAtivo(null)}>
        <defs>
          <linearGradient id={`dia-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5aa6f5" /><stop offset="100%" stopColor="#338ced" stopOpacity="0.45" />
          </linearGradient>
          <linearGradient id={`hoje-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f0dfbd" /><stop offset="100%" stopColor="#d8bd8a" stopOpacity="0.55" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={W - M.right} y1={y(t)} y2={y(t)} stroke="currentColor"
              strokeDasharray={t === 0 ? undefined : "2 6"} className={t === 0 ? "text-nevoa/30" : "text-nevoa/15"} />
            <text x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-nevoa/50 text-[11px] tabular-nums">{brlCompacto(t)}</text>
          </g>
        ))}
        {serie.map((p, i) => {
          const x = M.left + col * i + (col - bw) / 2;
          const eHoje = p.dia === hoje;
          const h = y(0) - y(p.bruto);
          return (
            <g key={p.dia} onMouseEnter={() => setAtivo(i)}>
              {ativo === i && <rect x={M.left + col * i} y={M.top} width={col} height={ih} rx={4} fill="#d8bd8a" fillOpacity={0.06} />}
              {p.bruto > 0 && (
                <rect x={x} y={y(p.bruto)} width={bw} height={h} rx={Math.min(3, bw / 2)}
                  fill={`url(#${eHoje ? "hoje" : "dia"}-${id})`} className="barra-sobe" style={{ animationDelay: `${150 + i * 18}ms` }} />
              )}
              {(p.n === 1 || p.n % 5 === 0 || eHoje) && (
                <text x={M.left + col * i + col / 2} y={H - 8} textAnchor="middle"
                  className={`text-[10px] ${eHoje ? "fill-champanhe-claro font-medium" : "fill-nevoa/45"}`}>{eHoje ? "hoje" : p.n}</text>
              )}
              <rect x={M.left + col * i} y={M.top} width={col} height={ih + M.bottom} fill="transparent" />
            </g>
          );
        })}
      </svg>
      {d && ativo !== null && (
        <div className="pointer-events-none absolute top-2 z-10 w-48 -translate-x-1/2 rounded-xl border border-champanhe/20 bg-abismo/90 px-4 py-3 text-xs shadow-[0_20px_50px_-10px_rgba(0,0,0,0.8)] backdrop-blur-xl"
          style={{ left: `${Math.min(88, Math.max(12, ((M.left + col * ativo + col / 2) / W) * 100))}%` }}>
          <p className="mb-1.5 font-display text-base text-champanhe-claro">{d.n.toString().padStart(2, "0")}/{mes.slice(5)}</p>
          <p className="flex justify-between text-nevoa"><span>Vendido</span><span className="tabular-nums text-creme">{brl(d.bruto)}</span></p>
          <p className="flex justify-between text-nevoa"><span>Pedidos</span><span className="tabular-nums text-creme">{d.pedidos}</span></p>
        </div>
      )}
    </div>
  );
}

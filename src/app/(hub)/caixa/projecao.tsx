"use client";

import { useId, useState, type CSSProperties } from "react";
import { brl, brlCompacto, dataBR } from "@/lib/formato";
import { Contador } from "../_ui/contador";

type Conta = { data: string; descricao: string; valor: number; tipo: "recorrente" | "pendente"; atrasada: boolean };
type Dia = { data: string; saldo: number; otimista: number; pessimista: number; contas: Conta[] };
type Marco = { dias: number; data: string; saldo: number; otimista: number; pessimista: number; contas: number; qtdContas: number };

const M = { top: 18, right: 16, bottom: 30, left: 70 };
const W = 1000;
const H = 320;
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const curta = (d: string) => `${d.slice(8)} ${MES[Number(d.slice(5, 7)) - 1]}`;
const diaSemana = (d: string) => SEMANA[new Date(`${d}T12:00:00Z`).getUTCDay()];

function passo(faixa: number, linhas = 4) {
  const bruto = faixa / linhas;
  const p = 10 ** Math.floor(Math.log10(bruto || 1));
  return [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= bruto) ?? bruto;
}

/**
 * Cartões de 30/60/90 dias + gráfico do saldo previsto. Clicar num cartão muda o alcance do gráfico.
 * Linha dourada = saldo previsto; faixa = entre o pior e o melhor ritmo do histórico; ◆ = contas a pagar.
 */
export function Projecao({ dias, marcos, saldoHoje }: { dias: Dia[]; marcos: Marco[]; saldoHoje: number }) {
  const id = useId().replace(/:/g, "");
  const [alcance, setAlcance] = useState(30);
  const [ativo, setAtivo] = useState<number | null>(null);

  const pts = dias.slice(0, alcance + 1);
  const valores = pts.flatMap((d) => [d.saldo, d.otimista, d.pessimista]);
  const minV = Math.min(0, ...valores);
  const maxV = Math.max(1, ...valores);
  const step = passo(maxV - minV);
  const base = Math.floor(minV / step) * step;
  const topo = Math.ceil(maxV / step) * step;
  const iw = W - M.left - M.right;
  const ih = H - M.top - M.bottom;
  const x = (i: number) => M.left + (i / alcance) * iw;
  const y = (v: number) => M.top + ih - ((v - base) / (topo - base || 1)) * ih;
  const caminho = (k: "saldo" | "otimista" | "pessimista") => pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join("");
  const faixa = `${caminho("otimista")}${pts.toReversed().map((p, i) => `L${x(pts.length - 1 - i).toFixed(1)},${y(p.pessimista).toFixed(1)}`).join("")}Z`;
  const area = `${caminho("saldo")}L${x(pts.length - 1)},${y(base)}L${x(0)},${y(base)}Z`;
  const ticks = Array.from({ length: Math.round((topo - base) / step) + 1 }, (_, i) => base + i * step);
  const marcasX = pts.map((p, i) => ({ p, i })).filter(({ i }) => i % (alcance <= 30 ? 5 : alcance <= 60 ? 10 : 15) === 0);
  const menorI = pts.reduce((m, p, i) => (p.saldo < pts[m].saldo ? i : m), 0);
  const p = ativo === null ? null : pts[ativo];
  const negativo = minV < 0;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        {marcos.map((m, i) => {
          const sel = m.dias === alcance;
          const delta = m.saldo - saldoHoje;
          return (
            <button key={m.dias} type="button" onClick={() => { setAlcance(m.dias); setAtivo(null); }} aria-pressed={sel}
              className={`cartao cartao-elevavel entra group flex flex-col p-5 text-left transition ${sel ? "ring-1 ring-champanhe/50 shadow-[0_0_40px_-12px_rgba(216,189,138,0.45)]" : "opacity-80 hover:opacity-100"}`}
              style={{ "--i": 2 + i } as CSSProperties}>
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-nevoa/60">Em {m.dias} dias</p>
                <span className={`rounded-full px-2 py-0.5 text-[10px] ring-1 transition ${sel ? "bg-champanhe/15 text-champanhe-claro ring-champanhe/40" : "text-nevoa/50 ring-white/10 group-hover:text-creme"}`}>
                  {curta(m.data)}
                </span>
              </div>
              <p className={`mt-5 text-[1.65rem] font-semibold leading-none tracking-tight ${m.saldo < 0 ? "text-negativo" : ""}`}>
                <Contador valor={m.saldo} atraso={300 + i * 80} />
              </p>
              <div className="mt-auto space-y-1 pt-4 text-xs text-nevoa/60">
                <p>
                  <span className={delta < 0 ? "text-negativo" : "text-champanhe-claro"}>{delta >= 0 ? "▲" : "▼"} {brl(Math.abs(delta))}</span> em relação a hoje
                </p>
                <p>Faixa: {brlCompacto(m.pessimista)} a {brlCompacto(m.otimista)}</p>
                <p>{m.qtdContas ? `${m.qtdContas} ${m.qtdContas === 1 ? "conta" : "contas"} a pagar · ${brl(m.contas)}` : "Nenhuma conta programada"}</p>
              </div>
            </button>
          );
        })}
      </div>

      <section className="cartao entra p-6" style={{ "--i": 5 } as CSSProperties}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2 text-xs text-nevoa">
            <span className="flex items-center gap-2 rounded-full bg-white/[0.03] px-3 py-1 ring-1 ring-white/[0.06]"><i className="h-0.5 w-4 rounded-full bg-champanhe shadow-[0_0_8px_#d8bd8a]" />Saldo previsto</span>
            <span className="flex items-center gap-2 rounded-full bg-white/[0.03] px-3 py-1 ring-1 ring-white/[0.06]"><i className="size-2.5 rounded-sm bg-champanhe/20 ring-1 ring-champanhe/30" />Faixa provável</span>
            <span className="flex items-center gap-2 rounded-full bg-white/[0.03] px-3 py-1 ring-1 ring-white/[0.06]"><i className="size-2 rotate-45 bg-saida" />Conta a pagar</span>
          </div>
          <div className="flex gap-1 rounded-full bg-white/[0.03] p-1 text-xs ring-1 ring-white/[0.06]">
            {[30, 60, 90].map((n) => (
              <button key={n} type="button" onClick={() => { setAlcance(n); setAtivo(null); }}
                className={`rounded-full px-3 py-1 transition duration-300 ${n === alcance ? "bg-champanhe/15 text-champanhe-claro ring-1 ring-champanhe/40" : "text-nevoa/60 hover:text-creme"}`}>
                {n} dias
              </button>
            ))}
          </div>
        </div>

        <div className="relative">
          <svg key={alcance} viewBox={`0 0 ${W} ${H}`} className="w-full touch-none" role="img"
            aria-label={`Saldo previsto para os próximos ${alcance} dias`}
            onMouseLeave={() => setAtivo(null)}
            onPointerMove={(ev) => {
              const r = ev.currentTarget.getBoundingClientRect();
              const px = ((ev.clientX - r.left) / r.width) * W;
              setAtivo(Math.min(alcance, Math.max(0, Math.round(((px - M.left) / iw) * alcance))));
            }}>
            <defs>
              <linearGradient id={`area-${id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#d8bd8a" stopOpacity="0.26" /><stop offset="100%" stopColor="#d8bd8a" stopOpacity="0" />
              </linearGradient>
              <linearGradient id={`traco-${id}`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#a88a55" /><stop offset="50%" stopColor="#f0dfbd" /><stop offset="100%" stopColor="#d8bd8a" />
              </linearGradient>
              <clipPath id={`abaixo-${id}`}><rect x={M.left} y={y(0)} width={iw} height={Math.max(0, M.top + ih - y(0))} /></clipPath>
            </defs>

            {ticks.map((t) => (
              <g key={t}>
                <line x1={M.left} x2={W - M.right} y1={y(t)} y2={y(t)} stroke="currentColor"
                  strokeDasharray={t === 0 ? undefined : "2 6"} className={t === 0 ? (negativo ? "text-negativo/50" : "text-nevoa/30") : "text-nevoa/15"} />
                <text x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-nevoa/50 text-[11px] tabular-nums">{brlCompacto(t)}</text>
              </g>
            ))}
            {negativo && <rect x={M.left} y={y(0)} width={iw} height={M.top + ih - y(0)} fill="#f18a59" opacity={0.05} />}
            {marcasX.map(({ p: d, i }) => (
              <text key={d.data} x={x(i)} y={H - 8} textAnchor="middle" className="fill-nevoa/50 text-[11px] tabular-nums">{i === 0 ? "hoje" : curta(d.data)}</text>
            ))}

            <path d={faixa} fill="#d8bd8a" opacity={0.09} className="area-aparece" />
            <path d={area} fill={`url(#area-${id})`} className="area-aparece" />
            <path d={caminho("saldo")} fill="none" stroke={`url(#traco-${id})`} strokeWidth={3} strokeLinejoin="round" pathLength={1} className="traco-desenha" />
            {negativo && <path d={caminho("saldo")} fill="none" stroke="#f18a59" strokeWidth={3} strokeLinejoin="round" clipPath={`url(#abaixo-${id})`} pathLength={1} className="traco-desenha" />}

            {/* Contas a pagar: losangos no rodapé do gráfico */}
            {pts.map((d, i) => d.contas.length > 0 && (
              <g key={d.data} className="area-aparece">
                <line x1={x(i)} x2={x(i)} y1={y(d.saldo) + 6} y2={M.top + ih - 6} stroke="#e76624" strokeOpacity={0.25} strokeDasharray="2 3" />
                <rect x={x(i) - 4} y={M.top + ih - 10} width={8} height={8} transform={`rotate(45 ${x(i)} ${M.top + ih - 6})`}
                  fill={d.contas.some((c) => c.atrasada) ? "#fbb315" : "#e76624"} />
              </g>
            ))}

            {/* Ponto mais apertado */}
            {menorI > 0 && (
              <g>
                <circle cx={x(menorI)} cy={y(pts[menorI].saldo)} r={9} fill="none" stroke={pts[menorI].saldo < 0 ? "#f18a59" : "#d8bd8a"} strokeOpacity={0.5} className="pulso" />
                <circle cx={x(menorI)} cy={y(pts[menorI].saldo)} r={4} fill={pts[menorI].saldo < 0 ? "#f18a59" : "#d8bd8a"} />
              </g>
            )}
            <circle cx={x(0)} cy={y(pts[0].saldo)} r={5} fill="#f0dfbd" stroke="#04080d" strokeWidth={2} />

            {p && ativo !== null && (
              <g>
                <line x1={x(ativo)} x2={x(ativo)} y1={M.top} y2={M.top + ih} stroke="#d8bd8a" strokeOpacity={0.35} strokeDasharray="3 4" />
                <circle cx={x(ativo)} cy={y(p.saldo)} r={6} fill={p.saldo < 0 ? "#f18a59" : "#d8bd8a"} stroke="#04080d" strokeWidth={2} />
              </g>
            )}
          </svg>

          {p && ativo !== null && (
            <div className="pointer-events-none absolute top-6 z-10 w-64 -translate-x-1/2 rounded-xl border border-champanhe/20 bg-abismo/90 px-4 py-3 text-xs shadow-[0_20px_50px_-10px_rgba(0,0,0,0.8)] backdrop-blur-xl"
              style={{ left: `${Math.min(84, Math.max(16, (x(ativo) / W) * 100))}%` }}>
              <p className="mb-2 font-display text-base text-champanhe-claro">
                {ativo === 0 ? "Hoje" : `${diaSemana(p.data)}, ${dataBR(p.data).slice(0, 5)}`}
                {ativo > 0 && <span className="ml-2 font-sans text-[11px] text-nevoa/50">daqui a {ativo} {ativo === 1 ? "dia" : "dias"}</span>}
              </p>
              <p className="flex justify-between gap-3 text-nevoa"><span>Saldo previsto</span>
                <span className={`tabular-nums font-medium ${p.saldo < 0 ? "text-negativo" : "text-creme"}`}>{brl(p.saldo)}</span></p>
              <p className="flex justify-between gap-3 text-nevoa/60"><span>Faixa</span>
                <span className="tabular-nums">{brlCompacto(p.pessimista)} a {brlCompacto(p.otimista)}</span></p>
              {p.contas.length > 0 && (
                <div className="mt-2 space-y-1 border-t border-white/10 pt-2">
                  {p.contas.map((c, k) => (
                    <p key={k} className="flex justify-between gap-3 text-nevoa">
                      <span className="truncate">{c.atrasada && <span className="text-alerta">atrasada · </span>}{c.descricao}</span>
                      <span className="tabular-nums text-saida">−{brl(c.valor)}</span>
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

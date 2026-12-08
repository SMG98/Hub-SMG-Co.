/** Minigráfico de linha (tendência), sem eixos. Desenha-se ao aparecer. */
export function Minigrafico({ valores, destaque, largura = 320, altura = 90, id }: {
  valores: number[]; destaque?: number; largura?: number; altura?: number; id: string;
}) {
  if (valores.length < 2) return null;
  const max = Math.max(1, ...valores);
  const pad = 6;
  const x = (i: number) => pad + (i / (valores.length - 1)) * (largura - pad * 2);
  const y = (v: number) => pad + (1 - v / max) * (altura - pad * 2);
  // curva suave (Catmull-Rom → Bézier)
  const pts = valores.map((v, i) => [x(i), y(v)] as const);
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
  }
  const area = `${d} L${pts.at(-1)![0]},${altura} L${pts[0][0]},${altura} Z`;
  const ponto = destaque !== undefined && destaque >= 0 ? pts[destaque] : undefined;
  return (
    <svg viewBox={`0 0 ${largura} ${altura}`} className="h-auto w-full overflow-visible" aria-hidden>
      <defs>
        <linearGradient id={`mg-a-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#d8bd8a" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#d8bd8a" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`mg-l-${id}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#a88a55" />
          <stop offset="100%" stopColor="#f0dfbd" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#mg-a-${id})`} className="area-aparece" />
      <path d={d} fill="none" stroke={`url(#mg-l-${id})`} strokeWidth={2} pathLength={1} className="traco-desenha" />
      {ponto && (
        <g className="area-aparece">
          <circle cx={ponto[0]} cy={ponto[1]} r={9} fill="#d8bd8a" fillOpacity={0.15} />
          <circle cx={ponto[0]} cy={ponto[1]} r={4} fill="#f0dfbd" stroke="#04080d" strokeWidth={2} />
        </g>
      )}
    </svg>
  );
}

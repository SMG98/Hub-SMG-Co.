/**
 * Efeitos sonoros do HUB, sintetizados na hora (Web Audio), sem arquivos de áudio.
 * Timbre "executivo": grave suave, acorde quente de sinos e uma reverberação curta.
 */

let ctx: AudioContext | null = null;

/** Prepara o áudio. Chame dentro de um clique/envio: o navegador só libera som após um gesto. */
export function prepararAudio() {
  if (typeof window === "undefined") return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    ctx = null;
  }
  return ctx;
}

/** Reverberação gerada (ruído com decaimento), para dar sensação de sala ampla. */
function reverb(c: AudioContext, segundos = 2.8) {
  const len = Math.floor(c.sampleRate * segundos);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
  }
  const conv = c.createConvolver();
  conv.buffer = buf;
  return conv;
}

function saida(c: AudioContext, volume: number) {
  const mestre = c.createGain();
  mestre.gain.value = volume;
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 3;
  mestre.connect(comp).connect(c.destination);
  const molhado = c.createGain();
  molhado.gain.value = 0.32;
  const rev = reverb(c);
  rev.connect(molhado).connect(mestre);
  return { seco: mestre, rev };
}

/** Sino suave: seno + harmônico, ataque curto e cauda longa. */
function sino(c: AudioContext, destinos: AudioNode[], freq: number, t: number, dur: number, vol: number) {
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  destinos.forEach((d) => g.connect(d));
  for (const [mult, v, tipo] of [[1, 1, "sine"], [2, 0.18, "sine"], [3.01, 0.05, "triangle"]] as const) {
    const o = c.createOscillator();
    o.type = tipo;
    o.frequency.value = freq * mult;
    o.detune.value = (Math.random() - 0.5) * 6;
    const gv = c.createGain();
    gv.gain.value = v;
    o.connect(gv).connect(g);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
}

/** Sopro de ar (ruído filtrado que varre do grave ao agudo, ou o contrário). */
function sopro(c: AudioContext, destinos: AudioNode[], t: number, dur: number, de: number, ate: number, vol: number) {
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.Q.value = 0.9;
  f.frequency.setValueAtTime(de, t);
  f.frequency.exponentialRampToValueAtTime(ate, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + dur * 0.55);
  g.gain.linearRampToValueAtTime(0, t + dur);
  src.connect(f).connect(g);
  destinos.forEach((x) => g.connect(x));
  src.start(t);
}

/** Abertura: grave que cresce, sopro subindo e um acorde de sinos (Lá maior com nona). */
export function somAbertura() {
  const c = prepararAudio();
  if (!c) return;
  const t = c.currentTime + 0.05;
  const { seco, rev } = saida(c, 0.55);
  const ambos = [seco, rev];

  // grave (sub) que cresce e some
  const sub = c.createOscillator();
  sub.type = "sine";
  sub.frequency.setValueAtTime(55, t);
  sub.frequency.exponentialRampToValueAtTime(41.2, t + 2.2);
  const gs = c.createGain();
  gs.gain.setValueAtTime(0, t);
  gs.gain.linearRampToValueAtTime(0.5, t + 0.45);
  gs.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
  sub.connect(gs).connect(seco);
  sub.start(t);
  sub.stop(t + 2.5);

  sopro(c, ambos, t, 0.9, 300, 2400, 0.07);

  // acorde em arpejo rápido: Lá2, Mi3, Lá3, Si3, Dó#4, Mi4
  [110, 164.81, 220, 246.94, 277.18, 329.63].forEach((f, i) =>
    sino(c, ambos, f * 2, t + 0.32 + i * 0.055, 3.2 - i * 0.2, 0.12 - i * 0.012));
}

/** Revelação do painel: sopro descendo e um toque agudo discreto. */
export function somRevela() {
  const c = prepararAudio();
  if (!c) return;
  const t = c.currentTime + 0.02;
  const { seco, rev } = saida(c, 0.45);
  sopro(c, [seco, rev], t, 0.8, 3200, 400, 0.06);
  sino(c, [seco, rev], 1318.5, t + 0.18, 1.6, 0.05);
  sino(c, [seco, rev], 1975.5, t + 0.26, 1.4, 0.03);
}

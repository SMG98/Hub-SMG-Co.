/**
 * Voz do Jarvis.
 * - "Natural": vozes neurais da Microsoft (Antonio, Francisca, Thalita) que o Microsoft Edge oferece de graça.
 *   São as mais humanas. Aparecem só no Edge; no Chrome não existem.
 * - "Neural": voz Piper (Faber, pt-BR) gerada no próprio navegador, grátis. Reserva para o Chrome.
 *   Na primeira vez o navegador baixa o modelo (~60 MB) e guarda; depois funciona até sem internet.
 * - "Sistema": as demais vozes do navegador (Google português, Luciana...).
 * - "Automática" (padrão): a natural do Edge se houver; senão a Faber.
 */

export const VOZ_NEURAL = "neural:pt_BR-faber-medium";
export const VOZ_AUTO = "auto";
const CHAVE_VOZ_ID = "hub-jarvis-voz-id";

export type OpcaoVoz = { id: string; nome: string; detalhe: string; natural?: boolean };

const vozesPtBr = () => typeof window !== "undefined" && "speechSynthesis" in window
  ? window.speechSynthesis.getVoices().filter((v) => v.lang.replace("_", "-").toLowerCase().startsWith("pt-br"))
  : [];

/** Voz neural da Microsoft ("Microsoft Antonio Online (Natural) - Portuguese (Brazil)"). */
const ehNatural = (v: SpeechSynthesisVoice) => /natural/i.test(v.name) || (/microsoft/i.test(v.name) && /online/i.test(v.name));
/** Ordem de preferência entre as naturais: voz masculina de assessor primeiro. */
const ORDEM_NATURAL = [/antonio/i, /francisca/i, /thalita/i, /.*/];
const nomeCurto = (n: string) => n.replace(/^Microsoft\s+/i, "").replace(/\s+Online.*$/i, "").replace(/\s*\(.*\)$/, "").replace(/\s+-\s+.*$/, "");

export function vozesNaturais() {
  const nat = vozesPtBr().filter(ehNatural);
  return ORDEM_NATURAL.flatMap((r) => nat.filter((v) => r.test(v.name))).filter((v, i, a) => a.indexOf(v) === i);
}

/** Vozes disponíveis: naturais do Edge, Faber e as demais do sistema em português do Brasil. */
export function listarVozes(): OpcaoVoz[] {
  const todas = vozesPtBr();
  const nat = vozesNaturais();
  return [
    ...nat.map((v) => ({ id: `sistema:${v.name}`, nome: `${nomeCurto(v.name)} (natural)`, detalhe: "A mais humana · grátis · Microsoft Edge", natural: true })),
    { id: VOZ_NEURAL, nome: "Faber (neural)", detalhe: "Grátis · roda no seu computador" },
    ...todas.filter((v) => !nat.includes(v)).map((v) => ({ id: `sistema:${v.name}`, nome: nomeCurto(v.name), detalhe: v.localService ? "Voz do sistema" : "Voz online do navegador" })),
  ];
}

export const vozSalva = () => (typeof localStorage === "undefined" ? VOZ_AUTO : localStorage.getItem(CHAVE_VOZ_ID) ?? VOZ_AUTO);
export const salvarVoz = (id: string) => localStorage.setItem(CHAVE_VOZ_ID, id);

/** Qual voz vai falar de fato: "auto" vira a natural do Edge (se houver) ou a Faber. */
export function vozEfetiva(id: string) {
  if (id !== VOZ_AUTO) {
    // Voz escolhida que sumiu (ex.: escolheu no Edge e abriu no Chrome): volta ao automático.
    if (!id.startsWith("sistema:") || vozesPtBr().some((v) => v.name === id.slice(8))) return id;
  }
  const nat = vozesNaturais()[0];
  return nat ? `sistema:${nat.name}` : VOZ_NEURAL;
}

// --------------------------------------------------------------- Neural ---

type Sessao = { predict(texto: string): Promise<Blob> };
let sessao: Promise<Sessao> | null = null;

/** Situação do download da voz neural, para mostrar na tela. */
export type Progresso = { fase: "baixando" | "pronta" | "erro"; pct?: number };
let aoProgresso: ((p: Progresso) => void) | null = null;
export const acompanharVoz = (fn: ((p: Progresso) => void) | null) => { aoProgresso = fn; };

function carregarNeural(): Promise<Sessao> {
  sessao ??= (async () => {
    const tts = await import("@mintplex-labs/piper-tts-web");
    const s = await tts.TtsSession.create({
      voiceId: VOZ_NEURAL.slice("neural:".length),
      // Arquivos servidos pelo próprio HUB (public/voz, copiados no npm install).
      wasmPaths: { onnxWasm: "/voz/", piperData: "/voz/piper_phonemize.data", piperWasm: "/voz/piper_phonemize.wasm" },
      progress: (p) => {
        if (p.url.endsWith(".onnx") && p.total) aoProgresso?.({ fase: "baixando", pct: Math.round((p.loaded / p.total) * 100) });
      },
    });
    aoProgresso?.({ fase: "pronta" });
    return s;
  })();
  sessao.catch(() => { sessao = null; aoProgresso?.({ fase: "erro" }); });
  return sessao;
}

/** Áudios já gerados (saudações), para tocar na hora, sem esperar a voz ser gerada. */
const prontos = new Map<string, Blob>();

/** Gera antes as frases curtas que o Jarvis usa toda hora (ex.: "Pois não, Stevam?"). */
export function preGerar(textos: string[]) {
  void (async () => {
    try {
      const s = await carregarNeural();
      for (const t of textos) if (!prontos.has(t)) prontos.set(t, await s.predict(t));
    } catch { /* sem voz neural: usa a do sistema */ }
  })();
}

/** Já deixa a voz neural pronta (baixa o modelo, se preciso) sem falar nada. */
export function prepararVozNeural() {
  void carregarNeural().catch(() => {});
}

/** Frases curtas para começar a falar logo, enquanto gera o resto. */
function frases(texto: string) {
  // Corta só no fim de frase (pontuação seguida de espaço), nunca dentro de "33.027".
  const partes = texto.split(/(?<=[.!?…])\s+/).map((p) => p.trim()).filter(Boolean);
  const r: string[] = [];
  for (const p of partes) {
    // A primeira frase vai sozinha (começa a falar mais rápido); as seguintes se juntam se forem curtas.
    if (r.length > 1 && (r.at(-1)!.length < 40 || p.length < 12)) r[r.length - 1] += ` ${p}`;
    else r.push(p);
  }
  return r;
}

// ---------------------------------------------------------------- Falar ---

let cancelarAtual: (() => void) | null = null;

export function calarVoz() {
  cancelarAtual?.();
  cancelarAtual = null;
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
}

function falarSistema(texto: string, nome: string | null, fim: () => void) {
  if (!("speechSynthesis" in window)) return fim();
  const synth = window.speechSynthesis;
  const vozes = vozesPtBr();
  const v = (nome && vozes.find((x) => x.name === nome)) || vozesNaturais()[0] || vozes.find((x) => /luciana|felipe/i.test(x.name)) || vozes[0];
  // Uma frase por vez: evita o corte de falas longas e soa com pausas mais naturais.
  const partes = frases(texto);
  partes.forEach((p, i) => {
    const u = new SpeechSynthesisUtterance(p);
    u.lang = "pt-BR";
    u.rate = v && ehNatural(v) ? 1 : 1.04;
    try { if (v) u.voice = v; } catch { /* voz inválida: usa a padrão */ }
    if (i === partes.length - 1) { u.onend = fim; u.onerror = fim; }
    else u.onerror = (e) => { if (e.error !== "interrupted" && e.error !== "canceled") fim(); };
    synth.speak(u);
  });
}

/**
 * Fala o texto com a voz escolhida e chama `fim` ao terminar (ou ao ser interrompida).
 * Se a voz neural falhar (sem internet na primeira vez, por exemplo), usa a voz do sistema.
 */
export function falarTexto(texto: string, escolhida: string, fim: () => void) {
  calarVoz();
  const vozId = vozEfetiva(escolhida);
  let terminou = false;
  const acabar = () => { if (!terminou) { terminou = true; fim(); } };

  if (!vozId.startsWith("neural:")) {
    falarSistema(texto, vozId.startsWith("sistema:") ? vozId.slice(8) : null, acabar);
    cancelarAtual = acabar;
    return;
  }

  let cancelado = false;
  let audio = null as HTMLAudioElement | null;
  cancelarAtual = () => { cancelado = true; audio?.pause(); acabar(); };

  const tocar = (wav: Blob) => new Promise<void>((ok) => {
    const url = URL.createObjectURL(wav);
    audio = new Audio(url);
    const fimAudio = () => { URL.revokeObjectURL(url); ok(); };
    audio.onended = fimAudio;
    audio.onerror = fimAudio;
    audio.onpause = fimAudio;
    audio.play().catch(fimAudio);
  });

  void (async () => {
    try {
      const pronto = prontos.get(texto);
      if (pronto) {
        await tocar(pronto);
        if (!cancelado) acabar();
        return;
      }
      const s = await carregarNeural();
      const partes = frases(texto);
      let proxima = s.predict(partes[0]);
      for (let i = 0; i < partes.length; i++) {
        const wav = await proxima;
        if (cancelado) return;
        // Gera a próxima frase enquanto esta toca.
        if (i + 1 < partes.length) proxima = s.predict(partes[i + 1]);
        await tocar(wav);
        if (cancelado) return;
      }
      acabar();
    } catch {
      if (!cancelado) falarSistema(texto, null, acabar);
    }
  })();
}

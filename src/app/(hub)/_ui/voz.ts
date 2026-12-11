/**
 * Voz do Jarvis.
 * - "Neural": voz Piper (Faber, pt-BR) gerada no próprio navegador, grátis e bem mais natural.
 *   Na primeira vez o navegador baixa o modelo (~60 MB) e guarda; depois funciona até sem internet.
 * - "Sistema": vozes que o Chrome oferece (Google português, Luciana...). Ficam como reserva.
 */

export const VOZ_NEURAL = "neural:pt_BR-faber-medium";
const CHAVE_VOZ_ID = "hub-jarvis-voz-id";

export type OpcaoVoz = { id: string; nome: string; detalhe: string };

/** Vozes disponíveis: a neural primeiro, depois as do sistema em português do Brasil. */
export function listarVozes(): OpcaoVoz[] {
  const sistema = typeof window !== "undefined" && "speechSynthesis" in window
    ? window.speechSynthesis.getVoices().filter((v) => v.lang.replace("_", "-").toLowerCase().startsWith("pt-br"))
    : [];
  return [
    { id: VOZ_NEURAL, nome: "Faber (neural)", detalhe: "Mais natural · grátis · roda no seu computador" },
    ...sistema.map((v) => ({ id: `sistema:${v.name}`, nome: v.name.replace(/\s*\(.*\)$/, ""), detalhe: v.localService ? "Voz do sistema" : "Voz do Google (online)" })),
  ];
}

export const vozSalva = () => (typeof localStorage === "undefined" ? VOZ_NEURAL : localStorage.getItem(CHAVE_VOZ_ID) ?? VOZ_NEURAL);
export const salvarVoz = (id: string) => localStorage.setItem(CHAVE_VOZ_ID, id);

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
  const partes = texto.match(/[^.!?…]+[.!?…]*/g)?.map((p) => p.trim()).filter(Boolean) ?? [texto];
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
  const u = new SpeechSynthesisUtterance(texto);
  u.lang = "pt-BR";
  u.rate = 1.04;
  const vozes = synth.getVoices().filter((v) => v.lang.replace("_", "-").toLowerCase().startsWith("pt-br"));
  const v = (nome && vozes.find((x) => x.name === nome)) || vozes.find((x) => /luciana|felipe/i.test(x.name)) || vozes[0];
  if (v) u.voice = v;
  u.onend = fim;
  u.onerror = fim;
  synth.speak(u);
}

/**
 * Fala o texto com a voz escolhida e chama `fim` ao terminar (ou ao ser interrompida).
 * Se a voz neural falhar (sem internet na primeira vez, por exemplo), usa a voz do sistema.
 */
export function falarTexto(texto: string, vozId: string, fim: () => void) {
  calarVoz();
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

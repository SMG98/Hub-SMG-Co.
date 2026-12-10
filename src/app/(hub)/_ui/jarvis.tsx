"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { IconeSeta, IconeX } from "../../_ui/icones";
import { removerChave, salvarChave, type EstadoChave } from "../jarvis/actions";

/**
 * Jarvis: assessor de voz do HUB.
 * - Com o microfone ligado, fica esperando "Olá Jarvis" (reconhecimento de voz do próprio Chrome, em pt-BR).
 * - Ouve o pedido, manda para /jarvis (que consulta os dados com o Claude, só leitura) e responde falando e na tela.
 * - Também aceita pergunta digitada. Ouvir não conta como uso: o login continua expirando após 30 min parado.
 */

type Fase = "parado" | "aguardando" | "ouvindo" | "pensando" | "falando";
type Turno = { de: "voce" | "jarvis"; texto: string; erro?: boolean };

// Tipos mínimos do reconhecimento de voz (ainda não estão no TypeScript padrão).
type Alternativa = { transcript: string };
type ResultadoVoz = { isFinal: boolean; 0: Alternativa };
type EventoVoz = { resultIndex: number; results: ArrayLike<ResultadoVoz> };
type Reconhecedor = {
  lang: string; continuous: boolean; interimResults: boolean;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: EventoVoz) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};

const CHAVE_ATIVO = "hub-jarvis-ativo";
const CHAVE_VOZ = "hub-jarvis-voz";

/** "Olá, Jarvis" e variações que o reconhecimento costuma escrever (Jarbas, Javis...). */
const DESPERTAR = /\b(?:(?:ola|oi|ei|hey|e ai|alo)[\s,!.]*)?(?:jarvis|jarvas|jarves|javis|jervis|jarbas|jarbes|jarvi|djarvis)\b[\s,!.?]*/;


/** Separa o pedido que veio junto com "Olá Jarvis". null = não chamou o Jarvis. */
function lerDespertar(frase: string): string | null {
  // Compara sem acentos, mas devolve o pedido com os acentos originais.
  const nfd = frase.normalize("NFD");
  let n = "";
  const origem: number[] = [];
  for (let i = 0; i < nfd.length; i++) {
    if (/[̀-ͯ]/.test(nfd[i])) continue;
    n += nfd[i].toLowerCase();
    origem.push(i);
  }
  const m = DESPERTAR.exec(n);
  if (!m) return null;
  const fim = m.index + m[0].length;
  const resto = fim < origem.length ? nfd.slice(origem[fim]) : "";
  return resto.normalize("NFC").replace(/^[\s,.!?]+/, "").trim();
}

/** Texto para falar: "R$ 1.234,56" vira "1.234 reais e 56 centavos". */
function falavel(t: string) {
  return t
    .replace(/[*#_`]/g, "")
    .replace(/R\$\s?(-?[\d.]+)(?:,(\d{2}))?/g, (_, inteiro: string, cent?: string) =>
      `${inteiro} reais${cent && cent !== "00" ? ` e ${Number(cent)} centavos` : ""}`);
}

function escolherVoz() {
  const vozes = window.speechSynthesis.getVoices().filter((v) => v.lang.replace("_", "-").toLowerCase().startsWith("pt-br"));
  return vozes.find((v) => /felipe/i.test(v.name)) ?? vozes.find((v) => /google/i.test(v.name)) ?? vozes[0] ?? null;
}

const STATUS: Record<Fase, string> = {
  parado: "Microfone desligado",
  aguardando: "Diga “Olá Jarvis”",
  ouvindo: "Estou ouvindo…",
  pensando: "Consultando o painel…",
  falando: "Respondendo",
};

export function Jarvis() {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [fase, setFaseEstado] = useState<Fase>("parado");
  const [conversa, setConversa] = useState<Turno[]>([]);
  const [parcial, setParcial] = useState("");
  const [texto, setTexto] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const [suporte, setSuporte] = useState({ ouvir: true, falar: true });
  const [voz, setVoz] = useState(true);
  const [config, setConfig] = useState<{ configurado: boolean; podeConfigurar: boolean } | null>(null);

  const faseRef = useRef<Fase>("parado");
  const ativoRef = useRef(false);
  const vozRef = useRef(true);
  const recRef = useRef<Reconhecedor | null>(null);
  const conversaRef = useRef<Turno[]>([]);
  const prazoRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fimRef = useRef<HTMLDivElement>(null);

  const setFase = useCallback((f: Fase) => { faseRef.current = f; setFaseEstado(f); }, []);

  const adicionar = useCallback((t: Turno) => {
    conversaRef.current = [...conversaRef.current, t].slice(-20);
    setConversa(conversaRef.current);
  }, []);

  useEffect(() => { fimRef.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [conversa, parcial, aberto]);

  const carregarConfig = useCallback(async () => {
    try {
      const r = await fetch("/jarvis", { redirect: "manual", cache: "no-store" });
      if (r.ok) setConfig(await r.json());
    } catch { /* sem rede: tenta de novo ao abrir */ }
  }, []);

  // ------------------------------------------------------------- Ouvir ---

  const iniciarEscuta = useCallback(() => {
    const rec = recRef.current;
    if (!rec || !ativoRef.current) return;
    try { rec.start(); } catch { /* já estava ouvindo */ }
  }, []);

  const pausarEscuta = useCallback(() => {
    try { recRef.current?.abort(); } catch { /* nada */ }
  }, []);

  // ------------------------------------------------------------- Falar ---

  const falar = useCallback((frase: string) => {
    if (!vozRef.current || !("speechSynthesis" in window)) {
      setFase(ativoRef.current ? "aguardando" : "parado");
      return;
    }
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(falavel(frase));
    u.lang = "pt-BR";
    u.rate = 1.04;
    const v = escolherVoz();
    if (v) u.voice = v;
    // Enquanto fala, não ouve (para não escutar a própria voz).
    pausarEscuta();
    setFase("falando");
    const terminou = () => {
      if (faseRef.current !== "falando") return;
      setFase(ativoRef.current ? "aguardando" : "parado");
      iniciarEscuta();
    };
    u.onend = terminou;
    u.onerror = terminou;
    synth.speak(u);
  }, [iniciarEscuta, pausarEscuta, setFase]);

  const calar = useCallback(() => {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    if (faseRef.current === "falando") {
      setFase(ativoRef.current ? "aguardando" : "parado");
      iniciarEscuta();
    }
  }, [iniciarEscuta, setFase]);

  // ---------------------------------------------------------- Perguntar ---

  const perguntar = useCallback(async (pergunta: string) => {
    pergunta = pergunta.trim();
    if (!pergunta || faseRef.current === "pensando") return;
    if (prazoRef.current) clearTimeout(prazoRef.current);
    setParcial("");
    setAviso(null);
    const historico = conversaRef.current.filter((t) => !t.erro).map(({ de, texto }) => ({ de, texto }));
    adicionar({ de: "voce", texto: pergunta });
    setAberto(true);
    setFase("pensando");
    try {
      const r = await fetch("/jarvis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pergunta, historico }),
        redirect: "manual",
      });
      // Sessão expirou (30 min sem uso): o servidor manda para o login.
      if (r.type === "opaqueredirect" || r.status === 401 || r.redirected) {
        adicionar({ de: "jarvis", texto: "Sua sessão expirou. Vou levar você para o login.", erro: true });
        ativoRef.current = false;
        pausarEscuta();
        setTimeout(() => router.replace("/login"), 1800);
        return;
      }
      const d = (await r.json().catch(() => ({}))) as { resposta?: string; abrir?: string; erro?: string; semChave?: boolean };
      if (!r.ok || !d.resposta) {
        if (d.semChave) void carregarConfig();
        adicionar({ de: "jarvis", texto: d.erro ?? "Não consegui responder agora.", erro: true });
        setFase(ativoRef.current ? "aguardando" : "parado");
        iniciarEscuta();
        return;
      }
      adicionar({ de: "jarvis", texto: d.resposta });
      if (d.abrir) router.push(d.abrir);
      falar(d.resposta);
    } catch {
      adicionar({ de: "jarvis", texto: "Sem conexão com o HUB. Confira se ele está rodando.", erro: true });
      setFase(ativoRef.current ? "aguardando" : "parado");
      iniciarEscuta();
    }
  }, [adicionar, carregarConfig, falar, iniciarEscuta, pausarEscuta, router, setFase]);

  const perguntarRef = useRef(perguntar);
  useEffect(() => { perguntarRef.current = perguntar; }, [perguntar]);

  // ------------------------------------------------- Reconhecimento de voz ---

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => Reconhecedor; webkitSpeechRecognition?: new () => Reconhecedor };
    const Classe = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    const podeFalar = "speechSynthesis" in window;
    if (podeFalar) window.speechSynthesis.getVoices(); // carrega a lista de vozes
    const vozSalva = localStorage.getItem(CHAVE_VOZ) !== "0";
    vozRef.current = vozSalva;
    // O que o navegador suporta só se sabe aqui (no servidor não existe window).
    queueMicrotask(() => {
      setSuporte({ ouvir: Boolean(Classe), falar: podeFalar });
      setVoz(vozSalva);
      void carregarConfig();
    });
    if (!Classe) return;

    const rec = new Classe();
    rec.lang = "pt-BR";
    rec.continuous = true;
    rec.interimResults = true;
    recRef.current = rec;

    const esperarPedido = () => {
      setFase("ouvindo");
      setAberto(true);
      setParcial("");
      if (prazoRef.current) clearTimeout(prazoRef.current);
      // Sem pedido em 8 segundos, volta a esperar "Olá Jarvis".
      prazoRef.current = setTimeout(() => {
        if (faseRef.current === "ouvindo") { setFase("aguardando"); setParcial(""); }
      }, 8000);
    };

    rec.onresult = (e) => {
      const f = faseRef.current;
      if (f === "pensando" || f === "falando") return;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        const frase = res[0].transcript.trim();
        if (!frase) continue;
        if (faseRef.current === "ouvindo") {
          if (!res.isFinal) { setParcial(frase); continue; }
          const pedido = lerDespertar(frase) ?? frase;
          if (pedido) void perguntarRef.current(pedido);
          continue;
        }
        // Aguardando: só reage quando ouve "Olá Jarvis".
        const pedido = lerDespertar(frase);
        if (pedido === null) continue;
        if (!res.isFinal) { esperarPedido(); setParcial(pedido); continue; }
        if (pedido) void perguntarRef.current(pedido);
        else esperarPedido();
      }
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        ativoRef.current = false;
        localStorage.setItem(CHAVE_ATIVO, "0");
        setFase("parado");
        setAviso("O Chrome bloqueou o microfone. Clique no cadeado ao lado do endereço, permita o Microfone e ligue de novo.");
      }
    };
    // O Chrome encerra a escuta de tempos em tempos; enquanto estiver ligado, recomeça sozinho.
    rec.onend = () => {
      if (ativoRef.current && faseRef.current !== "falando" && faseRef.current !== "pensando") {
        setTimeout(() => { try { rec.start(); } catch { /* já ouvindo */ } }, 250);
      }
    };

    if (localStorage.getItem(CHAVE_ATIVO) === "1") {
      ativoRef.current = true;
      queueMicrotask(() => setFase("aguardando"));
      try { rec.start(); } catch { /* nada */ }
    }

    return () => {
      ativoRef.current = false;
      rec.onend = null;
      try { rec.abort(); } catch { /* nada */ }
      if (podeFalar) window.speechSynthesis.cancel();
      if (prazoRef.current) clearTimeout(prazoRef.current);
    };
  }, [carregarConfig, setFase]);

  function alternarMicrofone() {
    setAviso(null);
    if (ativoRef.current) {
      ativoRef.current = false;
      localStorage.setItem(CHAVE_ATIVO, "0");
      pausarEscuta();
      setParcial("");
      if (faseRef.current === "aguardando" || faseRef.current === "ouvindo") setFase("parado");
    } else {
      ativoRef.current = true;
      localStorage.setItem(CHAVE_ATIVO, "1");
      if (faseRef.current === "parado") setFase("aguardando");
      iniciarEscuta();
    }
  }

  function alternarVoz() {
    vozRef.current = !vozRef.current;
    setVoz(vozRef.current);
    localStorage.setItem(CHAVE_VOZ, vozRef.current ? "1" : "0");
    if (!vozRef.current) calar();
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    const t = texto;
    setTexto("");
    void perguntar(t);
  }

  // Atalho: Esc fecha a janela.
  useEffect(() => {
    if (!aberto) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") setAberto(false); };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [aberto]);

  const ligado = fase !== "parado";

  return (
    <div className="nao-imprimir fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3 sm:bottom-7 sm:right-7">
      {aberto && (
        <section role="dialog" aria-label="Jarvis"
          className="jarvis-painel flex max-h-[min(620px,calc(100vh-8rem))] w-[min(400px,calc(100vw-2.5rem))] flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-marinho/85 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] backdrop-blur-2xl">
          <header className="flex items-center gap-3 border-b border-white/[0.06] px-5 py-4">
            <Orbe fase={fase} tamanho={34} />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="font-display text-xl text-creme">Jarvis</p>
              <p className="truncate text-[11px] tracking-wide text-nevoa/60" aria-live="polite">{STATUS[fase]}</p>
            </div>
            {suporte.falar && (
              <button type="button" onClick={alternarVoz} title={voz ? "Desligar a voz" : "Ligar a voz"}
                className="flex size-8 items-center justify-center rounded-lg text-nevoa/60 transition hover:bg-white/[0.06] hover:text-champanhe">
                <IconeAlto mudo={!voz} />
              </button>
            )}
            <button type="button" onClick={() => setAberto(false)} title="Fechar (Esc)"
              className="flex size-8 items-center justify-center rounded-lg text-nevoa/60 transition hover:bg-white/[0.06] hover:text-creme">
              <IconeX tamanho={16} />
            </button>
          </header>

          {config && !config.configurado ? (
            <ConfigurarChave podeConfigurar={config.podeConfigurar} aoSalvar={carregarConfig} />
          ) : (
            <>
              <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
                {conversa.length === 0 && !parcial && (
                  <div className="space-y-3 py-2 text-sm text-nevoa/70">
                    <p>Olá! Sou o assessor do seu HUB. Pergunte o que quiser sobre os números da loja.</p>
                    <ul className="space-y-1.5 text-[13px] text-nevoa/55">
                      {["Qual foi o lucro real de novembro?", "Quanto gastei com fornecedores este mês?", "Quais recorrentes faltam pagar?", "Como estão as vendas do Mercado Livre hoje?", "Abra o relatório de novembro"].map((s) => (
                        <li key={s}>
                          <button type="button" onClick={() => void perguntar(s)} className="link-sutil text-left">“{s}”</button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {conversa.map((t, i) => (
                  <div key={i} className={`jarvis-bolha ${t.de === "voce" ? "ml-8 rounded-br-md bg-white/[0.06] text-creme" : `mr-4 rounded-bl-md border ${t.erro ? "border-negativo/30 text-negativo" : "border-champanhe/20 text-creme"} bg-champanhe/[0.05]`}`}>
                    {t.texto}
                  </div>
                ))}
                {parcial && <div className="jarvis-bolha ml-8 rounded-br-md bg-white/[0.04] italic text-nevoa/70">{parcial}…</div>}
                {fase === "pensando" && (
                  <div className="jarvis-bolha mr-4 flex w-fit gap-1.5 rounded-bl-md border border-champanhe/20 bg-champanhe/[0.05]">
                    <span className="jarvis-ponto" /><span className="jarvis-ponto [animation-delay:.15s]" /><span className="jarvis-ponto [animation-delay:.3s]" />
                  </div>
                )}
                <div ref={fimRef} />
              </div>

              {aviso && <p className="mx-5 mb-2 rounded-lg border border-alerta/25 bg-alerta/[0.06] px-3 py-2 text-xs text-alerta">{aviso}</p>}
              {config?.podeConfigurar && conversa.length === 0 && (
                <button type="button" className="link-sutil mx-5 mb-2 w-fit text-[11px] text-nevoa/40"
                  onClick={async () => { await removerChave(); await carregarConfig(); }}>
                  Trocar a chave da Anthropic
                </button>
              )}
              {!suporte.ouvir && (
                <p className="mx-5 mb-2 text-xs text-nevoa/50">Este navegador não ouve comandos de voz. Use o Google Chrome ou digite abaixo.</p>
              )}

              <form onSubmit={enviar} className="flex items-center gap-2 border-t border-white/[0.06] p-3">
                {suporte.ouvir && (
                  <button type="button" onClick={alternarMicrofone} aria-pressed={ligado}
                    title={ligado ? "Desligar o microfone" : "Ligar o microfone"}
                    className={`flex size-11 shrink-0 items-center justify-center rounded-xl border transition ${ligado ? "border-champanhe/40 bg-champanhe/15 text-champanhe" : "border-white/[0.08] text-nevoa/60 hover:border-champanhe/30 hover:text-champanhe"}`}>
                    <IconeMicrofone desligado={!ligado} />
                  </button>
                )}
                <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ou digite sua pergunta…"
                  className="campo h-11 min-w-0 flex-1 px-3.5 text-sm" maxLength={1000} />
                <button type="submit" disabled={!texto.trim() || fase === "pensando"} title="Perguntar"
                  className="btn-primario flex size-11 shrink-0 items-center justify-center rounded-xl! p-0!">
                  <IconeSeta tamanho={17} className="seta" />
                </button>
              </form>
            </>
          )}
        </section>
      )}

      <button type="button"
        onClick={() => { if (fase === "falando") calar(); else setAberto((a) => !a); }}
        title={fase === "falando" ? "Parar de falar" : "Jarvis — seu assessor"}
        aria-label="Abrir o Jarvis"
        className="group relative flex items-center gap-3">
        {!aberto && ligado && (
          <span className="jarvis-dica pointer-events-none hidden rounded-full border border-white/[0.08] bg-marinho/80 px-3.5 py-1.5 text-xs text-nevoa/80 backdrop-blur-xl sm:block">
            {STATUS[fase]}
          </span>
        )}
        <Orbe fase={fase} tamanho={58} />
      </button>
    </div>
  );
}

/** Esfera animada: respira esperando, pulsa ouvindo, gira pensando e ondula falando. */
function Orbe({ fase, tamanho }: { fase: Fase; tamanho: number }) {
  return (
    <span className="jarvis-orbe" data-fase={fase} style={{ width: tamanho, height: tamanho }}>
      <span className="jarvis-anel" />
      <span className="jarvis-anel jarvis-anel-2" />
      <span className="jarvis-nucleo">
        <span className="jarvis-ondas">
          <i /><i /><i /><i /><i />
        </span>
      </span>
    </span>
  );
}

/** Primeira vez: colar a chave da Anthropic. */
function ConfigurarChave({ podeConfigurar, aoSalvar }: { podeConfigurar: boolean; aoSalvar: () => Promise<void> }) {
  const [estado, acao, salvando] = useActionState<EstadoChave, FormData>(async (a, f) => {
    const r = await salvarChave(a, f);
    if (r.ok) await aoSalvar();
    return r;
  }, {});

  if (!podeConfigurar) {
    return (
      <div className="space-y-2 px-5 py-6 text-sm text-nevoa/70">
        <p>O Jarvis ainda não foi ativado.</p>
        <p className="text-nevoa/50">Peça ao proprietário do HUB para colar a chave da Anthropic aqui.</p>
      </div>
    );
  }
  return (
    <form action={(f) => startTransition(() => acao(f))} className="space-y-4 overflow-y-auto px-5 py-5 text-sm">
      <div className="space-y-2 text-nevoa/75">
        <p className="text-creme">Falta só um passo para eu começar a trabalhar.</p>
        <p>Eu uso a inteligência do Claude, da Anthropic, para entender seus pedidos. Para isso preciso de uma chave:</p>
        <ol className="list-decimal space-y-1 pl-5 text-[13px] text-nevoa/60">
          <li>Abra <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer" className="link-sutil text-champanhe">platform.claude.com</a> e entre (ou crie a conta).</li>
          <li>Em <b className="font-medium text-nevoa/80">Billing</b>, adicione um pouco de crédito (US$ 5 já duram bastante).</li>
          <li>Em <b className="font-medium text-nevoa/80">API keys</b>, clique em <b className="font-medium text-nevoa/80">Create key</b> e copie.</li>
          <li>Cole aqui embaixo.</li>
        </ol>
        <p className="text-[12px] text-nevoa/45">Cada pergunta custa poucos centavos. A chave fica guardada cifrada no seu banco.</p>
      </div>
      <input name="chave" type="password" autoComplete="off" required placeholder="sk-ant-…" className="campo h-11 w-full px-3.5 font-mono text-sm" />
      {estado.erro && <p className="text-xs text-negativo">{estado.erro}</p>}
      <button disabled={salvando} className="btn-primario w-full justify-center">
        {salvando ? "Conferindo a chave…" : "Ativar o Jarvis"}
      </button>
    </form>
  );
}

function IconeMicrofone({ desligado }: { desligado?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="9" y="2.5" width="6" height="12" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0" /><path d="M12 18v3.5" />
      {desligado && <path d="m3 3 18 18" />}
    </svg>
  );
}

function IconeAlto({ mudo }: { mudo?: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M11 5 6 9H3v6h3l5 4Z" />
      {mudo ? <><path d="m22 9-6 6" /><path d="m16 9 6 6" /></> : <><path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M18.5 5.5a9 9 0 0 1 0 13" /></>}
    </svg>
  );
}

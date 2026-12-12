"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { IconeSeta, IconeX } from "../../_ui/icones";
import { acompanharVoz, calarVoz, falarTexto, listarVozes, preGerar, salvarVoz, VOZ_AUTO, VOZ_NEURAL, vozEfetiva, vozSalva, vozesNaturais, type OpcaoVoz, type Progresso } from "./voz";

/**
 * Jarvis: assessor de voz do HUB.
 * - Com o microfone ligado, fica esperando "Olá Jarvis" (reconhecimento de voz do próprio Chrome, em pt-BR).
 * - Ouve o pedido, manda para /jarvis (que entende o pedido e consulta os dados, só leitura) e responde falando e na tela.
 * - Também aceita pergunta digitada. Ouvir não conta como uso: o login continua expirando após 30 min parado.
 */

type Fase = "parado" | "aguardando" | "ouvindo" | "pensando" | "falando";
type Cartao = { rotulo: string; valor: string; detalhe?: string; tom?: "pos" | "neg" | "alerta" };
type Turno = { de: "voce" | "jarvis"; texto: string; erro?: boolean; cartoes?: Cartao[] };
type RespostaJarvis = { resposta?: string; abrir?: string; erro?: string; cartoes?: Cartao[] };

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
  const resto = (fim < origem.length ? nfd.slice(origem[fim]) : "").normalize("NFC").replace(/^[\s,.!?]+/, "").trim();
  // "Bom dia, Jarvis" sozinho: vira o pedido do briefing do dia.
  const antes = /(bom dia|boa tarde|boa noite)/.exec(n.slice(0, m.index))?.[1];
  return resto || antes || "";
}

/** Texto para falar: "R$ 1.234,56" vira "1.234 reais e 56 centavos". */
function falavel(t: string) {
  return t
    .replace(/[*#_`]/g, "")
    .replace(/R\$\s?(-?[\d.]+)(?:,(\d{2}))?/g, (_, inteiro: string, cent?: string) =>
      `${inteiro} reais${cent && cent !== "00" ? ` e ${Number(cent)} centavos` : ""}`);
}

const STATUS: Record<Fase, string> = {
  parado: "Microfone desligado",
  aguardando: "Diga “Olá Jarvis”",
  ouvindo: "Pode falar…",
  pensando: "Consultando o painel…",
  falando: "Respondendo",
};

const CHAVE_NOME = "hub-jarvis-nome";
/** Depois de responder, continua ouvindo por este tempo sem precisar de "Olá Jarvis". */
const CONVERSA_MS = 15_000;
/** Silêncio que encerra o pedido (mais rápido que esperar o Chrome fechar a frase). */
const SILENCIO_MS = 900;
/** Espera curta após "Olá Jarvis" para ver se o pedido veio junto, antes de cumprimentar. */
const SAUDAR_APOS_MS = 450;

const saudacoes = (nome: string) => nome
  ? [`Pois não, ${nome}?`, `Às suas ordens, ${nome}.`, `Estou aqui, ${nome}.`, `Diga, ${nome}.`]
  : ["Pois não?", "Às suas ordens.", "Estou aqui.", "Diga."];

const ENCERRAR = /^(obrigad[oa]|valeu|so isso|e so|era isso|tchau|ate mais|ate logo|pode parar|nada nao|nao obrigad)/;
const PARAR = /^(para|pare|chega|silencio|cala|espera)( |$)/;
const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

/** Fala só o começo de respostas longas; o texto completo fica na tela. */
function trechoFalado(t: string) {
  if (t.length <= 420) return t;
  const frases = t.split(/(?<=[.!?])\s+/);
  let r = "";
  for (const f of frases) { if ((r + f).length > 420 && r) break; r += `${f} `; }
  return `${r.trim()} Os detalhes estão na tela.`;
}

export function Jarvis({ nome: nomeSessao = "" }: { nome?: string }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [fase, setFaseEstado] = useState<Fase>("parado");
  const [conversa, setConversa] = useState<Turno[]>([]);
  const [parcial, setParcial] = useState("");
  const [texto, setTexto] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const [suporte, setSuporte] = useState({ ouvir: true, falar: true });
  const [voz, setVoz] = useState(true);

  const [ajustes, setAjustes] = useState(false);
  const [vozes, setVozes] = useState<OpcaoVoz[]>([]);
  const [vozId, setVozId] = useState(VOZ_AUTO);
  const [temNatural, setTemNatural] = useState(true);
  const [briefing, setBriefing] = useState<RespostaJarvis | null>(null);
  const briefingPedido = useRef(false);
  const [progresso, setProgresso] = useState<Progresso | null>(null);
  const [nome, setNome] = useState(nomeSessao);
  const vozIdRef = useRef(VOZ_AUTO);
  const nomeRef = useRef(nomeSessao);

  const faseRef = useRef<Fase>("parado");
  const ativoRef = useRef(false);
  const vozRef = useRef(true);
  const recRef = useRef<Reconhecedor | null>(null);
  const conversaRef = useRef<Turno[]>([]);
  const prazoRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const silencioRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saudarRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saudacaoRef = useRef(0);
  const fimRef = useRef<HTMLDivElement>(null);

  const setFase = useCallback((f: Fase) => { faseRef.current = f; setFaseEstado(f); }, []);

  const adicionar = useCallback((t: Turno) => {
    conversaRef.current = [...conversaRef.current, t].slice(-20);
    setConversa(conversaRef.current);
  }, []);

  useEffect(() => { fimRef.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [conversa, parcial, aberto]);

  const limparTimers = useCallback(() => {
    for (const r of [prazoRef, silencioRef, saudarRef]) if (r.current) { clearTimeout(r.current); r.current = null; }
  }, []);

  // ------------------------------------------------------------- Ouvir ---

  const iniciarEscuta = useCallback(() => {
    const rec = recRef.current;
    if (!rec || !ativoRef.current) return;
    try { rec.start(); } catch { /* já estava ouvindo */ }
  }, []);

  /** Recomeça a escuta do zero (descarta o que foi ouvido enquanto o Jarvis falava). */
  const reiniciarEscuta = useCallback(() => {
    try { recRef.current?.abort(); } catch { /* nada */ }
  }, []);

  /** Conversa aberta: ouve o próximo pedido sem precisar de "Olá Jarvis". */
  const abrirConversa = useCallback((ms = CONVERSA_MS) => {
    if (!ativoRef.current) { setFase("parado"); return; }
    setFase("ouvindo");
    setParcial("");
    if (prazoRef.current) clearTimeout(prazoRef.current);
    prazoRef.current = setTimeout(() => {
      if (faseRef.current === "ouvindo") { setFase("aguardando"); setParcial(""); }
    }, ms);
  }, [setFase]);

  // ------------------------------------------------------------- Falar ---

  /** Fala e, ao terminar, segue a conversa (ou volta a esperar "Olá Jarvis"). */
  const falar = useCallback((frase: string, depois: "conversa" | "aguardar" = "conversa") => {
    const seguir = () => {
      if (depois === "conversa") abrirConversa();
      else setFase(ativoRef.current ? "aguardando" : "parado");
      reiniciarEscuta();
    };
    if (!vozRef.current) { seguir(); return; }
    setFase("falando");
    // A escuta continua ligada: dá para interromper dizendo "Jarvis" ou "para".
    falarTexto(falavel(frase), vozIdRef.current, () => { if (faseRef.current === "falando") seguir(); });
  }, [abrirConversa, reiniciarEscuta, setFase]);

  const calar = useCallback(() => {
    calarVoz();
    if (faseRef.current === "falando") { abrirConversa(); reiniciarEscuta(); }
  }, [abrirConversa, reiniciarEscuta]);

  /** Resposta imediata ao "Olá Jarvis": cumprimenta pelo nome (áudio já pronto) e já fica ouvindo. */
  const saudar = useCallback(() => {
    setAberto(true);
    abrirConversa(8000);
    if (!vozRef.current) return;
    const lista = saudacoes(nomeRef.current);
    const frase = lista[saudacaoRef.current++ % lista.length];
    falarTexto(frase, vozIdRef.current, () => {});
  }, [abrirConversa]);

  // ---------------------------------------------------------- Perguntar ---

  const perguntar = useCallback(async (pergunta: string) => {
    pergunta = pergunta.trim();
    if (!pergunta || faseRef.current === "pensando") return;
    limparTimers();
    calarVoz();
    setParcial("");
    setAviso(null);
    const historico = conversaRef.current.filter((t) => !t.erro).map(({ de, texto }) => ({ de, texto }));
    adicionar({ de: "voce", texto: pergunta });
    setAberto(true);
    setFase("pensando");
    const encerrar = ENCERRAR.test(semAcento(pergunta));
    try {
      const r = await fetch("/jarvis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pergunta, historico, nome: nomeRef.current }),
        redirect: "manual",
      });
      // Sessão expirou (30 min sem uso): o servidor manda para o login.
      if (r.type === "opaqueredirect" || r.status === 401 || r.redirected) {
        adicionar({ de: "jarvis", texto: "Sua sessão expirou. Vou levar você para o login.", erro: true });
        ativoRef.current = false;
        reiniciarEscuta();
        setTimeout(() => router.replace("/login"), 1800);
        return;
      }
      const d = (await r.json().catch(() => ({}))) as RespostaJarvis;
      if (!r.ok || !d.resposta) {
        adicionar({ de: "jarvis", texto: d.erro ?? "Não consegui responder agora.", erro: true });
        abrirConversa();
        reiniciarEscuta();
        return;
      }
      adicionar({ de: "jarvis", texto: d.resposta, cartoes: d.cartoes });
      if (d.abrir) router.push(d.abrir);
      falar(trechoFalado(d.resposta), encerrar ? "aguardar" : "conversa");
    } catch {
      adicionar({ de: "jarvis", texto: "Sem conexão com o HUB. Confira se ele está rodando.", erro: true });
      abrirConversa();
      reiniciarEscuta();
    }
  }, [abrirConversa, adicionar, falar, limparTimers, reiniciarEscuta, router, setFase]);

  const perguntarRef = useRef(perguntar);
  const saudarRef2 = useRef(saudar);
  const calarRef = useRef(calar);
  useEffect(() => { perguntarRef.current = perguntar; saudarRef2.current = saudar; calarRef.current = calar; }, [perguntar, saudar, calar]);

  // ------------------------------------------------- Reconhecimento de voz ---

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => Reconhecedor; webkitSpeechRecognition?: new () => Reconhecedor };
    const Classe = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    const podeFalar = "speechSynthesis" in window;
    if (podeFalar) window.speechSynthesis.getVoices(); // carrega a lista de vozes
    const vozSalvaLigada = localStorage.getItem(CHAVE_VOZ) !== "0";
    vozRef.current = vozSalvaLigada;
    const nomeSalvo = localStorage.getItem(CHAVE_NOME);
    if (nomeSalvo !== null) nomeRef.current = nomeSalvo;
    // O que o navegador suporta só se sabe aqui (no servidor não existe window).
    const escolhida = vozSalva();
    vozIdRef.current = escolhida;
    acompanharVoz(setProgresso);
    // Voz carregada já na abertura da página e cumprimentos gerados antes: a resposta ao "Olá Jarvis" sai na hora.
    if (vozEfetiva(escolhida) === VOZ_NEURAL) preGerar(saudacoes(nomeRef.current));
    const atualizarVozes = () => { setVozes(listarVozes()); setTemNatural(vozesNaturais().length > 0); };
    if (podeFalar) window.speechSynthesis.addEventListener("voiceschanged", atualizarVozes);
    queueMicrotask(() => {
      setSuporte({ ouvir: Boolean(Classe), falar: podeFalar });
      setVoz(vozSalvaLigada);
      setVozId(escolhida);
      setNome(nomeRef.current);
      atualizarVozes();
    });
    if (!Classe) return;

    const rec = new Classe();
    rec.lang = "pt-BR";
    rec.continuous = true;
    rec.interimResults = true;
    recRef.current = rec;

    /** Pedido completo: envia (no fim da frase ou após um silêncio curto). */
    const enviarPedido = (pedido: string) => {
      if (silencioRef.current) clearTimeout(silencioRef.current);
      silencioRef.current = null;
      const p = pedido.trim();
      if (!p || faseRef.current !== "ouvindo") return;
      // Eco do próprio cumprimento: ignora.
      const n = semAcento(p);
      if (saudacoes(nomeRef.current).some((s) => semAcento(s).includes(n))) return;
      void perguntarRef.current(p);
    };

    rec.onresult = (e) => {
      const f = faseRef.current;
      if (f === "pensando") return;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        const frase = res[0].transcript.trim();
        if (!frase) continue;
        const desp = lerDespertar(frase);

        // Falando: só para se ouvir "Jarvis" ou "para" (o resto é a própria voz saindo da caixa de som).
        if (f === "falando") {
          if (desp !== null || PARAR.test(semAcento(frase))) {
            calarRef.current();
            if (desp) setParcial(desp);
          }
          continue;
        }

        if (f === "ouvindo") {
          const pedido = desp ?? frase;
          if (!pedido) continue;
          if (saudarRef.current) { clearTimeout(saudarRef.current); saudarRef.current = null; }
          if (prazoRef.current) { clearTimeout(prazoRef.current); prazoRef.current = null; }
          setParcial(pedido);
          if (res.isFinal) { enviarPedido(pedido); continue; }
          if (silencioRef.current) clearTimeout(silencioRef.current);
          silencioRef.current = setTimeout(() => enviarPedido(pedido), SILENCIO_MS);
          continue;
        }

        // Aguardando: só reage quando ouve "Olá Jarvis".
        if (desp === null) continue;
        setAberto(true);
        if (desp) {
          // O pedido veio junto ("Olá Jarvis, qual o lucro?"): sem cumprimento, vai direto.
          abrirConversa(8000);
          setParcial(desp);
          if (res.isFinal) enviarPedido(desp);
          else silencioRef.current = setTimeout(() => enviarPedido(desp), SILENCIO_MS);
          continue;
        }
        // Só "Olá Jarvis": cumprimenta pelo nome se nada mais vier logo em seguida.
        abrirConversa(8000);
        if (!saudarRef.current) {
          saudarRef.current = setTimeout(() => {
            saudarRef.current = null;
            if (faseRef.current === "ouvindo") saudarRef2.current();
          }, res.isFinal ? 0 : SAUDAR_APOS_MS);
        }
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
      if (ativoRef.current) setTimeout(() => { try { rec.start(); } catch { /* já ouvindo */ } }, 120);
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
      calarVoz();
      acompanharVoz(null);
      if (podeFalar) window.speechSynthesis.removeEventListener("voiceschanged", atualizarVozes);
      for (const r of [prazoRef, silencioRef, saudarRef]) if (r.current) clearTimeout(r.current);
    };
  }, [abrirConversa, setFase]);

  function alternarMicrofone() {
    setAviso(null);
    if (ativoRef.current) {
      ativoRef.current = false;
      localStorage.setItem(CHAVE_ATIVO, "0");
      limparTimers();
      try { recRef.current?.abort(); } catch { /* nada */ }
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

  function escolherVoz(id: string) {
    setVozId(id);
    vozIdRef.current = id;
    salvarVoz(id);
    if (vozEfetiva(id) === VOZ_NEURAL) preGerar(saudacoes(nomeRef.current));
  }

  function trocarNome(n: string) {
    const limpo = n.slice(0, 30);
    setNome(limpo);
    nomeRef.current = limpo.trim();
    localStorage.setItem(CHAVE_NOME, limpo.trim());
  }

  function testarVoz() {
    if (faseRef.current === "pensando") return;
    const n = nomeRef.current;
    falar(`Olá${n ? `, ${n}` : ""}. Eu sou o Jarvis, seu assessor. Posso te passar o resumo do dia, os números de qualquer mês e as contas a pagar. É só me chamar.`, "aguardar");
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

  // Briefing do dia: carregado quando o assessor abre pela primeira vez (só leitura, sem custo).
  const carregarBriefing = useCallback(async () => {
    briefingPedido.current = true;
    try {
      const r = await fetch("/jarvis", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ briefing: true, nome: nomeRef.current }), redirect: "manual",
      });
      if (!r.ok) { briefingPedido.current = false; return; }
      setBriefing((await r.json()) as RespostaJarvis);
    } catch { briefingPedido.current = false; }
  }, []);
  useEffect(() => { if (aberto && !briefingPedido.current) void carregarBriefing(); }, [aberto, carregarBriefing]);

  const ligado = fase !== "parado";
  const agora = new Date();
  const hora = agora.getHours();
  const saudacao = hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite";
  const hojeExtenso = agora.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const opcoesVoz: OpcaoVoz[] = [
    { id: VOZ_AUTO, nome: "Automática", detalhe: temNatural ? "Usa a voz natural do Edge" : "A mais humana disponível neste navegador" },
    ...vozes,
  ];

  return (
    <div className="nao-imprimir">
      {aberto && (
        <section role="dialog" aria-label="Jarvis, seu assessor"
          className="jarvis-painel fixed inset-y-3 right-3 z-50 flex w-[min(460px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-3xl border border-white/[0.08] bg-marinho/90 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)] backdrop-blur-2xl">
          <header className="flex items-center gap-3 border-b border-white/[0.06] px-6 py-4">
            <Orbe fase={fase} tamanho={38} />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="font-display text-[22px] text-creme">Jarvis</p>
              <p className="truncate text-[11px] uppercase tracking-[0.16em] text-nevoa/55" aria-live="polite">
                {fase === "falando" && progresso?.fase === "baixando" ? `Preparando a voz… ${progresso.pct ?? 0}%` : fase === "parado" ? "Seu assessor" : STATUS[fase]}
              </p>
            </div>
            <button type="button" onClick={() => setAjustes((a) => !a)} title="Nome e voz" aria-pressed={ajustes}
              className={`flex size-9 items-center justify-center rounded-xl transition hover:bg-white/[0.06] hover:text-champanhe ${ajustes ? "text-champanhe" : "text-nevoa/60"}`}>
              <IconeAjustes />
            </button>
            {suporte.falar && (
              <button type="button" onClick={alternarVoz} title={voz ? "Desligar a voz" : "Ligar a voz"}
                className="flex size-9 items-center justify-center rounded-xl text-nevoa/60 transition hover:bg-white/[0.06] hover:text-champanhe">
                <IconeAlto mudo={!voz} />
              </button>
            )}
            <button type="button" onClick={() => setAberto(false)} title="Fechar (Esc)"
              className="flex size-9 items-center justify-center rounded-xl text-nevoa/60 transition hover:bg-white/[0.06] hover:text-creme">
              <IconeX tamanho={16} />
            </button>
          </header>

          {ajustes && (
            <div className="space-y-3 border-b border-white/[0.06] bg-white/[0.02] px-6 py-4">
              <label className="block">
                <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.18em] text-nevoa/55">Como devo te chamar?</span>
                <input value={nome} onChange={(e) => trocarNome(e.target.value)} onBlur={() => { if (vozEfetiva(vozIdRef.current) === VOZ_NEURAL) preGerar(saudacoes(nomeRef.current)); }}
                  placeholder="Seu nome" className="campo h-10 w-full px-3 text-sm" maxLength={30} />
              </label>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-nevoa/55">Voz do Jarvis</p>
              {!temNatural && <DicaEdge />}
              <div className="max-h-52 space-y-1 overflow-y-auto">
                {opcoesVoz.map((v) => (
                  <label key={v.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 transition ${vozId === v.id ? "border-champanhe/40 bg-champanhe/[0.07]" : "border-transparent hover:bg-white/[0.04]"}`}>
                    <input type="radio" name="voz" className="accent-[#d8bd8a]" checked={vozId === v.id} onChange={() => escolherVoz(v.id)} />
                    <span className="min-w-0 leading-tight">
                      <span className="block text-sm text-creme">{v.nome}{v.natural && <span className="ml-2 rounded-full bg-champanhe/15 px-1.5 py-px text-[9px] font-semibold uppercase tracking-wider text-champanhe">Recomendada</span>}</span>
                      <span className="block text-[11px] text-nevoa/50">{v.detalhe}</span>
                    </span>
                  </label>
                ))}
              </div>
              {vozEfetiva(vozId) === VOZ_NEURAL && progresso?.fase === "baixando" && (
                <p className="text-[11px] text-champanhe">Baixando a voz pela primeira vez… {progresso.pct ?? 0}%</p>
              )}
              {vozEfetiva(vozId) === VOZ_NEURAL && progresso?.fase === "erro" && (
                <p className="text-[11px] text-alerta">Não consegui baixar a voz neural agora (confira a internet). Enquanto isso, uso a voz do sistema.</p>
              )}
              <button type="button" onClick={testarVoz} disabled={fase === "pensando"} className="btn-contorno w-full justify-center text-sm">
                {fase === "falando" ? "Falando…" : "Testar a voz"}
              </button>
            </div>
          )}

          <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
            {conversa.length === 0 && !parcial && (
              <div className="space-y-6">
                <div>
                  <p className="font-display text-[34px] leading-tight text-creme">{saudacao}{nome ? `, ${nome}` : ""}.</p>
                  <p className="mt-1 text-sm capitalize text-nevoa/55">{hojeExtenso}</p>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-champanhe/80">Briefing do dia</p>
                    <button type="button" onClick={() => void perguntar("Resumo do dia")} disabled={fase === "pensando"}
                      className="link-sutil flex items-center gap-1.5 text-xs text-nevoa/70">
                      <IconeAlto /> Ouvir o briefing
                    </button>
                  </div>
                  {briefing?.cartoes ? <Cartoes itens={briefing.cartoes} /> : (
                    <div className="grid grid-cols-2 gap-2.5">
                      {[0, 1, 2, 3].map((i) => <div key={i} className="jarvis-cartao h-[84px] animate-pulse" />)}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-nevoa/45">Pergunte, por exemplo</p>
                  <div className="flex flex-wrap gap-2">
                    {["Qual foi o lucro de novembro?", "Quanto gastei este mês?", "Quais contas fixas faltam pagar?", "Vendas do Mercado Livre hoje", "Abra o relatório de novembro"].map((s) => (
                      <button key={s} type="button" onClick={() => void perguntar(s)}
                        className="rounded-full border border-white/[0.08] px-3 py-1.5 text-xs text-nevoa/75 transition hover:border-champanhe/40 hover:bg-champanhe/[0.06] hover:text-creme">
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
                {suporte.falar && !temNatural && <DicaEdge />}
              </div>
            )}
            {conversa.map((t, i) => t.de === "voce" ? (
              <div key={i} className="jarvis-bolha ml-10 rounded-br-md bg-white/[0.06] text-creme">{t.texto}</div>
            ) : (
              <div key={i} className="jarvis-resposta space-y-3">
                <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-champanhe/70">
                  <span className="size-1.5 rounded-full bg-champanhe" /> Jarvis
                </div>
                <p className={`text-[15px] leading-relaxed ${t.erro ? "text-negativo" : "text-creme/95"}`}>{t.texto}</p>
                {t.cartoes && t.cartoes.length > 0 && <Cartoes itens={t.cartoes} />}
              </div>
            ))}
            {parcial && <div className="jarvis-bolha ml-10 rounded-br-md bg-white/[0.04] italic text-nevoa/70">{parcial}…</div>}
            {fase === "pensando" && (
              <div className="flex w-fit gap-1.5 py-2">
                <span className="jarvis-ponto" /><span className="jarvis-ponto [animation-delay:.15s]" /><span className="jarvis-ponto [animation-delay:.3s]" />
              </div>
            )}
            <div ref={fimRef} />
          </div>

          {aviso && <p className="mx-6 mb-2 rounded-lg border border-alerta/25 bg-alerta/[0.06] px-3 py-2 text-xs text-alerta">{aviso}</p>}
          {!suporte.ouvir && (
            <p className="mx-6 mb-2 text-xs text-nevoa/50">Este navegador não ouve comandos de voz. Use o Microsoft Edge ou o Google Chrome, ou digite abaixo.</p>
          )}

          <form onSubmit={enviar} className="flex items-center gap-2 border-t border-white/[0.06] p-4">
            {suporte.ouvir && (
              <button type="button" onClick={alternarMicrofone} aria-pressed={ligado}
                title={ligado ? "Desligar o microfone" : "Ligar o microfone"}
                className={`flex size-11 shrink-0 items-center justify-center rounded-xl border transition ${ligado ? "border-champanhe/40 bg-champanhe/15 text-champanhe" : "border-white/[0.08] text-nevoa/60 hover:border-champanhe/30 hover:text-champanhe"}`}>
                <IconeMicrofone desligado={!ligado} />
              </button>
            )}
            <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={ligado ? "Diga “Olá Jarvis” ou digite…" : "Digite sua pergunta…"}
              className="campo h-11 min-w-0 flex-1 px-3.5 text-sm" maxLength={1000} />
            <button type="submit" disabled={!texto.trim() || fase === "pensando"} title="Perguntar"
              className="btn-primario flex size-11 shrink-0 items-center justify-center rounded-xl! p-0!">
              <IconeSeta tamanho={17} className="seta" />
            </button>
          </form>
        </section>
      )}

      {!aberto && (
        <button type="button"
          onClick={() => { if (fase === "falando") calar(); else setAberto(true); }}
          title={fase === "falando" ? "Parar de falar" : "Jarvis, seu assessor"}
          aria-label="Abrir o Jarvis"
          className="group fixed bottom-5 right-5 z-40 flex items-center gap-3 sm:bottom-7 sm:right-7">
          {ligado && (
            <span className="jarvis-dica pointer-events-none hidden rounded-full border border-white/[0.08] bg-marinho/80 px-3.5 py-1.5 text-xs text-nevoa/80 backdrop-blur-xl sm:block">
              {STATUS[fase]}
            </span>
          )}
          <Orbe fase={fase} tamanho={58} />
        </button>
      )}
    </div>
  );
}

/** Números em destaque da resposta. */
function Cartoes({ itens }: { itens: Cartao[] }) {
  const cor = { pos: "text-emerald-300", neg: "text-negativo", alerta: "text-alerta" } as const;
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {itens.map((c, i) => (
        <div key={i} className={`jarvis-cartao ${itens.length % 2 === 1 && i === 0 ? "col-span-2" : ""}`} style={{ animationDelay: `${i * 60}ms` }}>
          <p className="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-nevoa/50">{c.rotulo}</p>
          <p className={`mt-1.5 font-display text-[22px] leading-none tabular-nums ${c.tom ? cor[c.tom] : "text-creme"}`}>{c.valor}</p>
          {c.detalhe && <p className="mt-1.5 truncate text-[11px] text-nevoa/55">{c.detalhe}</p>}
        </div>
      ))}
    </div>
  );
}

function DicaEdge() {
  return (
    <p className="rounded-xl border border-champanhe/20 bg-champanhe/[0.05] px-3 py-2.5 text-xs leading-relaxed text-nevoa/80">
      <span className="text-champanhe">Dica:</span> para a voz mais humana (grátis), abra o HUB no <strong className="font-medium text-creme">Microsoft Edge</strong>. Lá aparecem as vozes naturais Antonio, Francisca e Thalita.
    </p>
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

function IconeMicrofone({ desligado }: { desligado?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="9" y="2.5" width="6" height="12" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0" /><path d="M12 18v3.5" />
      {desligado && <path d="m3 3 18 18" />}
    </svg>
  );
}

function IconeAjustes() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden>
      <path d="M4 7h10" /><path d="M18 7h2" /><circle cx="16" cy="7" r="2" />
      <path d="M4 17h4" /><path d="M12 17h8" /><circle cx="10" cy="17" r="2" />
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

"use client";

import { createPortal } from "react-dom";
import { useRef, useState, type ReactNode, type RefObject } from "react";
import { IconeCheck, IconeX } from "../../../_ui/icones";

export const rotulo = "mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.18em] text-nevoa/55";
export const campo = "campo h-11 px-3.5 text-sm";

/** Data de hoje no fuso de quem está usando (AAAA-MM-DD). */
export function hoje() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/** Abre e fecha um <dialog> com a animação de saída do HUB. */
export function useJanela() {
  const ref = useRef<HTMLDialogElement>(null);
  const [fechando, setFechando] = useState(false);
  return {
    ref,
    fechando,
    abrir: () => ref.current?.showModal(),
    fechar: () => {
      setFechando(true);
      setTimeout(() => { ref.current?.close(); setFechando(false); }, 260);
    },
  };
}

/** Moldura das janelas de Fornecedores: título, botão fechar e o formulário. */
export function Janela({ refJanela, fechando, fechar, sobretitulo, titulo, destaque, idTitulo, children }: {
  refJanela: RefObject<HTMLDialogElement | null>; fechando: boolean; fechar: () => void;
  sobretitulo: string; titulo: string; destaque: string; idTitulo: string; children: ReactNode;
}) {
  return (
    <dialog ref={refJanela} onCancel={(e) => { e.preventDefault(); fechar(); }}
      onClick={(e) => { if (e.target === e.currentTarget) fechar(); }}
      className={`janela ${fechando ? "janela-fechando" : ""}`} aria-labelledby={idTitulo}>
      <div className="cartao relative max-h-[92vh] overflow-y-auto p-6 sm:p-8">
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <p className="mb-2 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.3em] text-champanhe">
              <span className="h-px w-6 bg-champanhe/60" />{sobretitulo}
            </p>
            <h2 id={idTitulo} className="font-display text-4xl leading-none tracking-tight">
              {titulo} <em className="texto-dourado pr-1">{destaque}</em>
            </h2>
          </div>
          <button type="button" onClick={fechar} aria-label="Fechar"
            className="group/fechar flex size-9 shrink-0 items-center justify-center rounded-full text-nevoa/60 ring-1 ring-white/10 transition hover:bg-white/[0.06] hover:text-creme hover:ring-champanhe/40">
            <IconeX tamanho={16} className="transition-transform duration-500 group-hover/fechar:rotate-90" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Erro({ texto }: { texto?: string }) {
  if (!texto) return null;
  return <p role="alert" className="entra mt-5 rounded-xl border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{texto}</p>;
}

/** Aviso que aparece e some sozinho, no body (fora do cabeçalho animado). */
export function Aviso({ chave, texto }: { chave?: number; texto?: string }) {
  if (!chave || typeof document === "undefined") return null;
  return createPortal(
    <div key={chave} role="status" className="aviso pointer-events-none fixed bottom-6 right-6 z-50 flex items-center gap-3 rounded-2xl px-5 py-4 text-sm">
      <span className="flex size-7 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-300/30">
        <IconeCheck tamanho={15} />
      </span>
      {texto}
    </div>,
    document.body,
  );
}

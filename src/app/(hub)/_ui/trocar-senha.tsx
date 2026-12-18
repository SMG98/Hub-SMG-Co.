"use client";

import { createPortal } from "react-dom";
import { startTransition, useActionState, useRef, useState, type FormEvent } from "react";
import { IconeChave, IconeCheck, IconeX } from "../../_ui/icones";
import { trocarSenha, type EstadoSenha } from "../conta/actions";

const rotulo = "mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.18em] text-nevoa/55";
const campo = "campo h-11 px-3.5 text-sm";

/** Botão com chave ao lado do nome + janela para trocar a própria senha. */
export function TrocarSenha() {
  const janela = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const atualRef = useRef<HTMLInputElement>(null);
  const [fechando, setFechando] = useState(false);
  const [estado, acao, salvando] = useActionState<EstadoSenha, FormData>(async (anterior, dados) => {
    const r = await trocarSenha(anterior, dados);
    if (r.ok) { formRef.current?.reset(); fechar(); }
    return r;
  }, {});

  function abrir() {
    janela.current?.showModal();
    setTimeout(() => atualRef.current?.focus(), 60);
  }

  function fechar() {
    setFechando(true);
    setTimeout(() => { janela.current?.close(); setFechando(false); }, 260);
  }

  function enviar(e: FormEvent<HTMLFormElement>) {
    // Enviado à mão para os campos não se apagarem quando der erro.
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    startTransition(() => acao(dados));
  }

  return (
    <>
      <button type="button" onClick={abrir} title="Trocar senha" aria-label="Trocar senha"
        className="group/senha flex size-9 shrink-0 items-center justify-center rounded-lg text-nevoa/70 transition hover:bg-champanhe/10 hover:text-champanhe">
        <IconeChave tamanho={17} className="transition-transform duration-500 ease-[var(--ease-mola)] group-hover/senha:-rotate-12" />
      </button>

      <dialog ref={janela} onCancel={(e) => { e.preventDefault(); fechar(); }}
        onClick={(e) => { if (e.target === janela.current) fechar(); }}
        style={{ width: "min(460px, calc(100vw - 2rem))" }}
        className={`janela ${fechando ? "janela-fechando" : ""}`} aria-labelledby="trocar-senha-titulo">
        <form ref={formRef} onSubmit={enviar} className="cartao relative p-6 sm:p-8">
          <div className="mb-6 flex items-start justify-between gap-4">
            <div>
              <p className="mb-2 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.3em] text-champanhe">
                <span className="h-px w-6 bg-champanhe/60" />Sua conta
              </p>
              <h2 id="trocar-senha-titulo" className="font-display text-4xl leading-none tracking-tight">
                Trocar <em className="texto-dourado pr-1">senha.</em>
              </h2>
            </div>
            <button type="button" onClick={fechar} aria-label="Fechar"
              className="group/fechar flex size-9 shrink-0 items-center justify-center rounded-full text-nevoa/60 ring-1 ring-white/10 transition hover:bg-white/[0.06] hover:text-creme hover:ring-champanhe/40">
              <IconeX tamanho={16} className="transition-transform duration-500 group-hover/fechar:rotate-90" />
            </button>
          </div>

          <div className="space-y-4">
            <label className="block"><span className={rotulo}>Senha atual</span>
              <input ref={atualRef} name="atual" type="password" autoComplete="current-password" required className={campo} />
            </label>
            <label className="block"><span className={rotulo}>Nova senha</span>
              <input name="nova" type="password" autoComplete="new-password" required minLength={8} className={campo}
                placeholder="mínimo de 8 caracteres" />
            </label>
            <label className="block"><span className={rotulo}>Repita a nova senha</span>
              <input name="repetida" type="password" autoComplete="new-password" required minLength={8} className={campo} />
            </label>
          </div>

          {estado.erro && !salvando && (
            <p role="alert" className="entra mt-5 rounded-xl border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{estado.erro}</p>
          )}

          <div className="mt-7 flex flex-wrap items-center justify-end gap-3">
            <button type="button" onClick={fechar} className="btn-contorno h-11 px-5 text-sm">Cancelar</button>
            <button disabled={salvando} className="btn-primario h-11 px-6 text-sm">
              {salvando ? "Salvando…" : <><IconeCheck tamanho={16} />Salvar nova senha</>}
            </button>
          </div>
        </form>
      </dialog>

      {/* No body: dentro da barra lateral animada o "fixed" ficaria preso a ela. */}
      {!!estado.ok && createPortal(
        <div key={estado.ok} role="status" className="aviso pointer-events-none fixed bottom-6 right-6 z-50 flex items-center gap-3 rounded-2xl px-5 py-4 text-sm">
          <span className="flex size-7 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-300/30">
            <IconeCheck tamanho={15} />
          </span>
          Senha trocada. Use a nova no próximo login.
        </div>,
        document.body,
      )}
    </>
  );
}

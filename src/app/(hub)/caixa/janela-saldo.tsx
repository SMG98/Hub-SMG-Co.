"use client";

import { startTransition, useActionState, useRef, useState, type FormEvent } from "react";
import { IconeCheck, IconeX } from "../../_ui/icones";
import { salvarSaldo, type EstadoSaldo } from "./actions";

const rotulo = "mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.18em] text-nevoa/55";
const campo = "campo h-11 px-3.5 text-sm tabular-nums";

/** Botão + janela para informar quanto tem hoje nas contas. */
export function JanelaSaldo({ hoje, rotuloBotao, destaque = false }: { hoje: string; rotuloBotao: string; destaque?: boolean }) {
  const janela = useRef<HTMLDialogElement>(null);
  const [fechando, setFechando] = useState(false);
  const [estado, acao, salvando] = useActionState<EstadoSaldo, FormData>(async (anterior, dados) => {
    const r = await salvarSaldo(anterior, dados);
    if (r.salvos !== anterior.salvos && !r.erro) fechar();
    return r;
  }, {});

  function fechar() {
    setFechando(true);
    setTimeout(() => { janela.current?.close(); setFechando(false); }, 260);
  }
  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    startTransition(() => acao(dados));
  }

  return (
    <>
      <button type="button" onClick={() => janela.current?.showModal()}
        className={`${destaque ? "btn-primario" : "btn-contorno"} h-10 px-4 text-sm`}>{rotuloBotao}</button>

      <dialog ref={janela} onCancel={(e) => { e.preventDefault(); fechar(); }}
        onClick={(e) => { if (e.target === janela.current) fechar(); }}
        className={`janela ${fechando ? "janela-fechando" : ""}`} aria-labelledby="saldo-titulo">
        <form onSubmit={enviar} className="cartao relative p-6 sm:p-8">
          <div className="mb-6 flex items-start justify-between gap-4">
            <div>
              <p className="mb-2 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.3em] text-champanhe">
                <span className="h-px w-6 bg-champanhe/60" />Ponto de partida
              </p>
              <h2 id="saldo-titulo" className="font-display text-4xl leading-none tracking-tight">
                Quanto tem <em className="texto-dourado pr-1">na conta?</em>
              </h2>
              <p className="mt-2 max-w-sm text-xs text-nevoa/60">
                Some o que está nos bancos e no Mercado Pago (disponível para saque). Daqui para a frente o HUB soma e desconta os lançamentos sozinho.
              </p>
            </div>
            <button type="button" onClick={fechar} aria-label="Fechar"
              className="group/fechar flex size-9 shrink-0 items-center justify-center rounded-full text-nevoa/60 ring-1 ring-white/10 transition hover:bg-white/[0.06] hover:text-creme hover:ring-champanhe/40">
              <IconeX tamanho={16} className="transition-transform duration-500 group-hover/fechar:rotate-90" />
            </button>
          </div>

          <div className="mb-5 grid gap-3 sm:grid-cols-2">
            <label><span className={rotulo}>Saldo nas contas</span>
              <input name="valor" required inputMode="decimal" autoComplete="off" placeholder="ex.: 24.325,56" className={campo} autoFocus />
            </label>
            <label><span className={rotulo}>Em que dia</span>
              <input name="data" type="date" required defaultValue={hoje} max={hoje} className={campo} />
            </label>
            <label className="sm:col-span-2"><span className={rotulo}>Observação (opcional)</span>
              <input name="obs" maxLength={300} autoComplete="off" placeholder="ex.: Santander + Nubank + Mercado Pago" className={campo.replace(" tabular-nums", "")} />
            </label>
          </div>

          {estado.erro && <p className="mb-4 rounded-lg bg-negativo/10 px-3 py-2 text-sm text-negativo">{estado.erro}</p>}

          <div className="flex justify-end gap-3">
            <button type="button" onClick={fechar} className="btn-contorno h-11 px-5 text-sm">Cancelar</button>
            <button type="submit" disabled={salvando} className="btn-primario h-11 px-6 text-sm">
              <IconeCheck tamanho={16} />{salvando ? "Salvando…" : "Salvar saldo"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

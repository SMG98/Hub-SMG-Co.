"use client";

import { createPortal } from "react-dom";
import { startTransition, useActionState, useRef, useState, type FormEvent } from "react";
import { IconeCheck, IconeMais, IconeX } from "../../_ui/icones";
import { salvarLancamento, type EstadoLancamento } from "./actions";
import { CamposLancamento, type OpcoesLancamento, type TipoLancamento } from "./campos-lancamento";

/** Data de hoje no fuso de quem está usando (AAAA-MM-DD). */
function hoje() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/** Botão "Novo lançamento" + janela com o formulário (entrada ou saída). */
export function NovoLancamento({ opcoes }: { opcoes: OpcoesLancamento }) {
  const janela = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const valorRef = useRef<HTMLInputElement>(null);
  const [tipo, setTipo] = useState<TipoLancamento>("saida");
  const [data, setData] = useState("");
  const [fechando, setFechando] = useState(false);
  const [estado, acao, salvando] = useActionState<EstadoLancamento, FormData>(async (anterior, dados) => {
    const r = await salvarLancamento(anterior, dados);
    // Depois de salvar: limpa e fecha (ou deixa aberto para o próximo).
    if (r.salvos) {
      formRef.current?.reset();
      if (r.outro) valorRef.current?.focus();
      else fechar();
    }
    return r;
  }, {});

  function abrir() {
    if (!data) setData(hoje());
    janela.current?.showModal();
    setTimeout(() => valorRef.current?.focus(), 60);
  }

  function fechar() {
    setFechando(true);
    setTimeout(() => { janela.current?.close(); setFechando(false); }, 260);
  }

  function enviar(e: FormEvent<HTMLFormElement>) {
    // Enviado à mão para o formulário não se apagar quando der erro.
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const dados = new FormData(e.currentTarget, submitter);
    startTransition(() => acao(dados));
  }

  const entrada = tipo === "entrada";

  return (
    <>
      <button type="button" onClick={abrir} className="btn-primario group/novo h-12 px-6 text-sm">
        <IconeMais tamanho={17} className="transition-transform duration-500 ease-[var(--ease-mola)] group-hover/novo:rotate-90" />
        Novo lançamento
      </button>

      <dialog ref={janela} onCancel={(e) => { e.preventDefault(); fechar(); }}
        onClick={(e) => { if (e.target === janela.current) fechar(); }}
        className={`janela ${fechando ? "janela-fechando" : ""}`} aria-labelledby="novo-lancamento-titulo">
        <form ref={formRef} onSubmit={enviar} className="cartao relative max-h-[92vh] overflow-y-auto p-6 sm:p-8">
          <div className="mb-6 flex items-start justify-between gap-4">
            <div>
              <p className="mb-2 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.3em] text-champanhe">
                <span className="h-px w-6 bg-champanhe/60" />Novo lançamento
              </p>
              <h2 id="novo-lancamento-titulo" className="font-display text-4xl leading-none tracking-tight">
                Registrar <em className="texto-dourado pr-1">{entrada ? "entrada." : "saída."}</em>
              </h2>
            </div>
            <button type="button" onClick={fechar} aria-label="Fechar"
              className="group/fechar flex size-9 shrink-0 items-center justify-center rounded-full text-nevoa/60 ring-1 ring-white/10 transition hover:bg-white/[0.06] hover:text-creme hover:ring-champanhe/40">
              <IconeX tamanho={16} className="transition-transform duration-500 group-hover/fechar:rotate-90" />
            </button>
          </div>

          <CamposLancamento opcoes={opcoes} tipo={tipo} setTipo={setTipo} data={data} setData={setData} valorRef={valorRef} />

          {estado.erro && !salvando && (
            <p role="alert" className="entra mt-5 rounded-xl border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{estado.erro}</p>
          )}

          <div className="mt-7 flex flex-wrap items-center justify-end gap-3">
            <button type="button" onClick={fechar} className="btn-contorno h-11 px-5 text-sm">Cancelar</button>
            <button name="depois" value="outro" disabled={salvando} className="btn-contorno h-11 px-5 text-sm">
              Salvar e lançar outro
            </button>
            <button name="depois" value="fechar" disabled={salvando} className="btn-primario h-11 px-6 text-sm">
              {salvando ? "Salvando…" : <><IconeCheck tamanho={16} />Salvar lançamento</>}
            </button>
          </div>
        </form>
      </dialog>

      {/* Aviso que aparece e some sozinho (animação no CSS). */}
      {/* No body: dentro do cabeçalho animado o "fixed" ficaria preso ao cabeçalho. */}
      {!!estado.salvos && createPortal(
        <div key={estado.salvos} role="status" className="aviso pointer-events-none fixed bottom-6 right-6 z-50 flex items-center gap-3 rounded-2xl px-5 py-4 text-sm">
          <span className="flex size-7 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-300/30">
            <IconeCheck tamanho={15} />
          </span>
          {estado.resumo}
        </div>,
        document.body,
      )}
    </>
  );
}

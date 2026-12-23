"use client";

import { createPortal } from "react-dom";
import { startTransition, useActionState, useRef, useState, type FormEvent } from "react";
import { IconeCheck, IconeMais, IconeRepetir, IconeCartao, IconeX } from "../../_ui/icones";
import { salvarRecorrente, type EstadoNovaRecorrente } from "./actions";
import type { OpcoesLancamento } from "./campos-lancamento";

const rotulo = "mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.18em] text-nevoa/55";
const campo = "campo h-11 px-3.5 text-sm";

/** Mês de hoje no fuso de quem está usando (AAAA-MM). */
function mesHoje() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 7);
}

/** Botão "Nova recorrente" + janela para cadastrar uma despesa fixa ou parcelada. */
export function NovaRecorrente({ opcoes }: { opcoes: OpcoesLancamento }) {
  const janela = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const nomeRef = useRef<HTMLInputElement>(null);
  const [tipo, setTipo] = useState<"recorrente" | "parcelamento">("recorrente");
  const [inicio, setInicio] = useState("");
  const [fechando, setFechando] = useState(false);
  const [estado, acao, salvando] = useActionState<EstadoNovaRecorrente, FormData>(async (anterior, dados) => {
    const r = await salvarRecorrente(anterior, dados);
    if (r.salvos !== anterior.salvos && !r.erro) {
      formRef.current?.reset();
      setTipo("recorrente");
      fechar();
    }
    return r;
  }, {});

  const custoFixo = opcoes.categorias.find((c) => c.nome === "Custo Fixo")?.id ?? "";
  const mercadoPago = opcoes.contas.find((c) => c.nome === "Mercado Pago")?.id ?? "";
  const pix = opcoes.meios.find((c) => c.nome === "PIX")?.id ?? "";

  function abrir() {
    if (!inicio) setInicio(mesHoje());
    janela.current?.showModal();
    setTimeout(() => nomeRef.current?.focus(), 60);
  }

  function fechar() {
    setFechando(true);
    setTimeout(() => { janela.current?.close(); setFechando(false); }, 260);
  }

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    startTransition(() => acao(dados));
  }

  const parcelado = tipo === "parcelamento";

  return (
    <>
      <button type="button" onClick={abrir} className="btn-primario group/nova h-11 px-5 text-sm">
        <IconeMais tamanho={16} className="transition-transform duration-500 ease-[var(--ease-mola)] group-hover/nova:rotate-90" />
        Nova recorrente
      </button>

      <dialog ref={janela} onCancel={(e) => { e.preventDefault(); fechar(); }}
        onClick={(e) => { if (e.target === janela.current) fechar(); }}
        className={`janela ${fechando ? "janela-fechando" : ""}`} aria-labelledby="nova-recorrente-titulo">
        <form ref={formRef} onSubmit={enviar} className="cartao relative max-h-[92vh] overflow-y-auto p-6 sm:p-8">
          <input type="hidden" name="tipo" value={tipo} />

          <div className="mb-6 flex items-start justify-between gap-4">
            <div>
              <p className="mb-2 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.3em] text-champanhe">
                <span className="h-px w-6 bg-champanhe/60" />Nova despesa recorrente
              </p>
              <h2 id="nova-recorrente-titulo" className="font-display text-4xl leading-none tracking-tight">
                Cadastrar <em className="texto-dourado pr-1">{parcelado ? "parcelamento." : "conta fixa."}</em>
              </h2>
            </div>
            <button type="button" onClick={fechar} aria-label="Fechar"
              className="group/fechar flex size-9 shrink-0 items-center justify-center rounded-full text-nevoa/60 ring-1 ring-white/10 transition hover:bg-white/[0.06] hover:text-creme hover:ring-champanhe/40">
              <IconeX tamanho={16} className="transition-transform duration-500 group-hover/fechar:rotate-90" />
            </button>
          </div>

          <div className="seletor-tipo mb-6" data-variante="champanhe" data-tipo={parcelado ? "direita" : "esquerda"} role="radiogroup" aria-label="Tipo">
            <span className="seletor-pilula" aria-hidden />
            {(["recorrente", "parcelamento"] as const).map((t) => (
              <button key={t} type="button" role="radio" aria-checked={tipo === t} onClick={() => setTipo(t)}
                className={`relative z-10 flex h-11 flex-1 items-center justify-center gap-2 text-sm font-medium transition-colors duration-300 ${tipo === t ? "text-creme" : "text-nevoa/55 hover:text-nevoa"}`}>
                {t === "recorrente" ? <IconeRepetir tamanho={16} /> : <IconeCartao tamanho={16} />}
                {t === "recorrente" ? "Todo mês" : "Parcelado"}
              </button>
            ))}
          </div>

          <label className="mb-5 block">
            <span className={rotulo}>{parcelado ? "Valor de cada parcela" : "Valor por mês"}</span>
            <span className="valor-grande group/valor relative flex items-baseline gap-3 rounded-2xl px-5 py-4">
              <span className="shrink-0 whitespace-nowrap text-lg font-medium text-[#f3b08b]">− R$</span>
              <input name="valor" inputMode="decimal" autoComplete="off" required placeholder="0,00"
                className="w-full bg-transparent text-4xl font-semibold tracking-tight tabular-nums text-creme outline-none placeholder:text-nevoa/25" />
            </span>
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="sm:col-span-2"><span className={rotulo}>Nome da despesa</span>
              <input ref={nomeRef} name="descricao" required maxLength={120} autoComplete="off" className={campo}
                placeholder={parcelado ? "ex.: Máquina de costura" : "ex.: Up Seller, Contabilidade, Internet…"} />
            </label>
            <label><span className={rotulo}>Dia do vencimento</span>
              <input name="dia" type="number" min={1} max={31} required placeholder="ex.: 10" className={campo} />
            </label>
            <label><span className={rotulo}>{parcelado ? "Mês da 1ª parcela" : "Começa em"}</span>
              <input type="month" name="inicio" required value={inicio} onChange={(e) => setInicio(e.target.value)} className={campo} />
            </label>
            {parcelado && (
              <label className="entra-suave sm:col-span-2"><span className={rotulo}>Quantas parcelas</span>
                <input name="parcelas" type="number" min={2} max={120} required placeholder="ex.: 10" className={campo} />
              </label>
            )}
            <label><span className={rotulo}>Categoria</span>
              <select name="categoria" required defaultValue={custoFixo} className={campo}>
                <option value="" disabled>Escolha a categoria</option>
                {opcoes.categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
            </label>
            <label><span className={rotulo}>Conta</span>
              <select name="conta" defaultValue={mercadoPago} className={campo}>
                <option value="">—</option>
                {opcoes.contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
            </label>
            <label><span className={rotulo}>Meio de pagamento</span>
              <select name="meio" defaultValue={pix} className={campo}>
                <option value="">—</option>
                {opcoes.meios.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
            </label>
          </div>

          <p className="mt-5 text-xs leading-relaxed text-nevoa/50">
            Depois de salvar, ela aparece na lista com o botão para lançar o mês. Nada é lançado sozinho.
          </p>

          {estado.erro && !salvando && (
            <p role="alert" className="entra mt-5 rounded-xl border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{estado.erro}</p>
          )}

          <div className="mt-7 flex flex-wrap items-center justify-end gap-3">
            <button type="button" onClick={fechar} className="btn-contorno h-11 px-5 text-sm">Cancelar</button>
            <button disabled={salvando} className="btn-primario h-11 px-6 text-sm">
              {salvando ? "Salvando…" : <><IconeCheck tamanho={16} />Salvar recorrente</>}
            </button>
          </div>
        </form>
      </dialog>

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

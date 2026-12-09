"use client";

import { createPortal } from "react-dom";
import { startTransition, useActionState, useRef, useState, type FormEvent } from "react";
import { IconeCheck, IconeChevronBaixo, IconeMais, IconeSaida, IconeTendencia, IconeX } from "../../_ui/icones";
import { salvarLancamento, type EstadoLancamento } from "./actions";

type Opcao = { id: string; nome: string };
export type OpcoesLancamento = {
  categorias: Opcao[]; canais: Opcao[]; contas: Opcao[]; fornecedores: Opcao[]; meios: Opcao[];
};

const rotulo = "mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.18em] text-nevoa/55";
const campo = "campo h-11 px-3.5 text-sm";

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
  const [tipo, setTipo] = useState<"saida" | "entrada">("saida");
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
          <input type="hidden" name="tipo" value={tipo} />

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

          {/* Entrada / Saída: pílula que desliza */}
          <div className="seletor-tipo mb-6" data-tipo={tipo} role="radiogroup" aria-label="Tipo">
            <span className="seletor-pilula" aria-hidden />
            {(["saida", "entrada"] as const).map((t) => (
              <button key={t} type="button" role="radio" aria-checked={tipo === t} onClick={() => setTipo(t)}
                className={`relative z-10 flex h-11 flex-1 items-center justify-center gap-2 text-sm font-medium transition-colors duration-300 ${tipo === t ? "text-creme" : "text-nevoa/55 hover:text-nevoa"}`}>
                {t === "saida" ? <IconeSaida tamanho={16} /> : <IconeTendencia tamanho={16} />}
                {t === "saida" ? "Saída" : "Entrada"}
              </button>
            ))}
          </div>

          {/* Valor em destaque */}
          <label className="mb-5 block">
            <span className={rotulo}>Valor</span>
            <span className="valor-grande group/valor relative flex items-baseline gap-3 rounded-2xl px-5 py-4">
              <span className={`shrink-0 whitespace-nowrap text-lg font-medium ${entrada ? "text-[#9cc8f6]" : "text-[#f3b08b]"}`}>{entrada ? "+ R$" : "− R$"}</span>
              <input ref={valorRef} name="valor" inputMode="decimal" autoComplete="off" required placeholder="0,00"
                className="w-full bg-transparent text-4xl font-semibold tracking-tight tabular-nums text-creme outline-none placeholder:text-nevoa/25" />
            </span>
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label><span className={rotulo}>Data</span>
              <input type="date" name="data" required value={data} onChange={(e) => setData(e.target.value)} className={campo} />
            </label>
            <label><span className={rotulo}>Situação</span>
              <select name="status" defaultValue="pago" className={campo}>
                <option value="pago">{entrada ? "Recebida" : "Paga"}</option>
                <option value="pendente">{entrada ? "A receber" : "A pagar"}</option>
              </select>
            </label>
            <label className="sm:col-span-2"><span className={rotulo}>Descrição</span>
              <input name="descricao" maxLength={200} autoComplete="off" className={campo}
                placeholder={entrada ? "ex.: Repasse semanal Shopee" : "ex.: ADS ML, Frete NS, DAS…"} />
            </label>

            {entrada ? (
              <label key="canal"><span className={rotulo}>Canal</span>
                <select name="canal" required defaultValue="" className={campo}>
                  <option value="" disabled>Escolha o canal</option>
                  {opcoes.canais.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              </label>
            ) : (
              <label key="categoria"><span className={rotulo}>Categoria</span>
                <select name="categoria" required defaultValue="" className={campo}>
                  <option value="" disabled>Escolha a categoria</option>
                  {opcoes.categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              </label>
            )}
            <label><span className={rotulo}>Conta</span>
              <select name="conta" defaultValue="" className={campo}>
                <option value="">—</option>
                {opcoes.contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
            </label>
            <label><span className={rotulo}>Meio de pagamento</span>
              <select name="meio" defaultValue="" className={campo}>
                <option value="">—</option>
                {opcoes.meios.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
            </label>
            <label><span className={rotulo}>Fornecedor</span>
              <input name="fornecedor" list="lista-fornecedores" maxLength={120} autoComplete="off" className={campo}
                placeholder="Escolha ou digite um novo" />
              <datalist id="lista-fornecedores">
                {opcoes.fornecedores.map((f) => <option key={f.id} value={f.nome} />)}
              </datalist>
            </label>
          </div>

          <details className="detalhes group/det mt-5 rounded-xl ring-1 ring-white/[0.06]">
            <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-xs font-medium uppercase tracking-[0.18em] text-nevoa/60 transition hover:text-champanhe-claro">
              Mais detalhes (opcional)
              <IconeChevronBaixo tamanho={15} className="transition-transform duration-500 group-open/det:rotate-180" />
            </summary>
            <div className="grid gap-4 border-t border-white/[0.06] p-4 sm:grid-cols-2">
              <label><span className={rotulo}>Competência (mês)</span>
                <input type="month" name="competencia" className={campo} />
              </label>
              <label><span className={rotulo}>REFs de produto</span>
                <input name="refs" autoComplete="off" className={campo} placeholder="ex.: 11.003, K100" />
              </label>
              <label><span className={rotulo}>Pedidos</span>
                <input name="pedidos" inputMode="numeric" className={campo} placeholder="0" />
              </label>
              <label><span className={rotulo}>Pares</span>
                <input name="pares" inputMode="numeric" className={campo} placeholder="0" />
              </label>
              <label><span className={rotulo}>Valor da amostra</span>
                <input name="amostraValor" inputMode="decimal" className={campo} placeholder="0,00" />
              </label>
              <label><span className={rotulo}>Link</span>
                <input name="link" type="url" className={campo} placeholder="https://…" />
              </label>
              <label className="sm:col-span-2"><span className={rotulo}>Observação</span>
                <textarea name="obs" rows={2} maxLength={1000} className="campo px-3.5 py-2.5 text-sm" />
              </label>
              {entrada && (
                <label className="flex items-center gap-3 text-sm text-nevoa/80 sm:col-span-2">
                  <input type="checkbox" name="naoFaturamento" className="size-4 accent-[#d8bd8a]" />
                  Não é venda (ex.: resgate de aplicação). Não entra no faturamento.
                </label>
              )}
            </div>
          </details>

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

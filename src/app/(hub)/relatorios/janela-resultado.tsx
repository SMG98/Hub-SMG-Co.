"use client";

import { startTransition, useActionState, useRef, useState, type FormEvent } from "react";
import { brl, lerValorBR, nomeMes } from "@/lib/formato";
import { IconeCheck, IconeX } from "../../_ui/icones";
import { salvarResultado, type EstadoResultado } from "./actions";

const rotulo = "mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.18em] text-nevoa/55";
const campo = "campo h-11 px-3.5 text-sm tabular-nums";

export type ValoresResultado = Partial<Record<string, number | string | null>>;

type Campo = { k: string; r: string; dica?: string };
const GRUPOS: { titulo: string; campos: Campo[] }[] = [
  { titulo: "Vendas", campos: [
    { k: "faturamentoBruto", r: "Faturamento bruto" },
    { k: "cancelado", r: "Cancelado e devolvido" },
  ] },
  { titulo: "Custos da venda", campos: [
    { k: "custoProdutos", r: "Custo dos pares vendidos" },
    { k: "tarifa", r: "Tarifa do Mercado Livre" },
    { k: "frete", r: "Frete vendedor" },
    { k: "imposto", r: "Imposto (valor pago)" },
  ] },
  { titulo: "Despesas do mês", campos: [
    { k: "ads", r: "Mercado Ads (valor pago)" },
    { k: "despesasOperacao", r: "Despesas da operação" },
    { k: "custosFixos", r: "Custos fixos" },
    { k: "proLabore", r: "Pró-labore (retirada)" },
  ] },
  { titulo: "Posição de caixa no fechamento (opcional)", campos: [
    { k: "saldoConta", r: "Na conta" },
    { k: "aReceber", r: "A receber do Mercado Livre" },
    { k: "aPagarFornecedores", r: "A pagar aos fornecedores" },
  ] },
];

const paraCampo = (v: number | string | null | undefined) =>
  typeof v === "number" ? v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : (v ?? "");

/** Botão + janela para digitar (ou corrigir) o resultado real do mês: das vendas ao lucro real. */
export function JanelaResultado({ mes, valores, rotuloBotao }: { mes: string; valores: ValoresResultado | null; rotuloBotao: string }) {
  const janela = useRef<HTMLDialogElement>(null);
  const [fechando, setFechando] = useState(false);
  const [v, setV] = useState<Record<string, string>>({});
  const [estado, acao, salvando] = useActionState<EstadoResultado, FormData>(async (anterior, dados) => {
    const r = await salvarResultado(anterior, dados);
    if (r.salvos !== anterior.salvos && !r.erro) fechar();
    return r;
  }, {});

  function abrir() {
    setV(Object.fromEntries(Object.entries(valores ?? {}).map(([k, x]) => [k, String(paraCampo(x))])));
    janela.current?.showModal();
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

  const n = (k: string) => lerValorBR(v[k] ?? "") ?? 0;
  const aprovadas = n("faturamentoBruto") - n("cancelado");
  const bruto = aprovadas - n("custoProdutos") - n("tarifa") - n("frete") - n("imposto");
  const liquido = bruto - n("ads") - n("despesasOperacao") - n("custosFixos");
  const real = liquido - n("proLabore");

  return (
    <>
      <button type="button" onClick={abrir} className="btn-contorno nao-imprimir h-10 px-4 text-sm">{rotuloBotao}</button>

      <dialog ref={janela} onCancel={(e) => { e.preventDefault(); fechar(); }}
        onClick={(e) => { if (e.target === janela.current) fechar(); }}
        className={`janela ${fechando ? "janela-fechando" : ""}`} aria-labelledby="resultado-titulo">
        <form onSubmit={enviar} className="cartao relative max-h-[92vh] overflow-y-auto p-6 sm:p-8">
          <input type="hidden" name="mes" value={mes} />
          <div className="mb-6 flex items-start justify-between gap-4">
            <div>
              <p className="mb-2 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.3em] text-champanhe">
                <span className="h-px w-6 bg-champanhe/60" />Resultado real
              </p>
              <h2 id="resultado-titulo" className="font-display text-4xl leading-none tracking-tight">
                Fechar <em className="texto-dourado pr-1">{nomeMes(mes)}.</em>
              </h2>
              <p className="mt-2 max-w-md text-xs text-nevoa/60">
                Use os números do Resumo Financeiro do Mercado Turbo e os valores que você realmente pagou de Ads e imposto.
              </p>
            </div>
            <button type="button" onClick={fechar} aria-label="Fechar"
              className="group/fechar flex size-9 shrink-0 items-center justify-center rounded-full text-nevoa/60 ring-1 ring-white/10 transition hover:bg-white/[0.06] hover:text-creme hover:ring-champanhe/40">
              <IconeX tamanho={16} className="transition-transform duration-500 group-hover/fechar:rotate-90" />
            </button>
          </div>

          {GRUPOS.map((g) => (
            <fieldset key={g.titulo} className="mb-5">
              <legend className="mb-3 text-xs font-medium text-champanhe-claro">{g.titulo}</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {g.campos.map((c) => (
                  <label key={c.k}><span className={rotulo}>{c.r}</span>
                    <input name={c.k} inputMode="decimal" autoComplete="off" placeholder="0,00" className={campo}
                      value={v[c.k] ?? ""} onChange={(e) => setV({ ...v, [c.k]: e.target.value })} />
                  </label>
                ))}
              </div>
            </fieldset>
          ))}

          <div className="mb-5 grid gap-3 sm:grid-cols-2">
            <label><span className={rotulo}>Pares vendidos</span>
              <input name="paresVendidos" inputMode="numeric" autoComplete="off" placeholder="ex.: 1971" className={campo}
                value={v.paresVendidos ?? ""} onChange={(e) => setV({ ...v, paresVendidos: e.target.value })} />
            </label>
            <label><span className={rotulo}>De onde vieram os números</span>
              <input name="fonte" maxLength={200} autoComplete="off" placeholder="ex.: Mercado Turbo" className={campo.replace(" tabular-nums", "")}
                value={v.fonte ?? ""} onChange={(e) => setV({ ...v, fonte: e.target.value })} />
            </label>
            <label className="sm:col-span-2"><span className={rotulo}>Observação</span>
              <input name="obs" maxLength={1000} autoComplete="off" className={campo.replace(" tabular-nums", "")}
                value={v.obs ?? ""} onChange={(e) => setV({ ...v, obs: e.target.value })} />
            </label>
          </div>

          <div className="mb-5 grid grid-cols-3 gap-3 rounded-xl border border-champanhe/20 bg-champanhe/[0.04] p-4 text-xs">
            <div><p className="text-nevoa/55">Lucro bruto</p><p className="mt-1 text-sm font-medium tabular-nums">{brl(bruto)}</p></div>
            <div><p className="text-nevoa/55">Lucro líquido</p><p className="mt-1 text-sm font-medium tabular-nums">{brl(liquido)}</p></div>
            <div><p className="text-nevoa/55">Lucro real</p><p className={`mt-1 text-sm font-semibold tabular-nums ${real < 0 ? "text-negativo" : "text-champanhe-claro"}`}>{brl(real)}</p></div>
          </div>

          {estado.erro && <p className="mb-4 rounded-lg bg-negativo/10 px-3 py-2 text-sm text-negativo">{estado.erro}</p>}

          <div className="flex justify-end gap-3">
            <button type="button" onClick={fechar} className="btn-contorno h-11 px-5 text-sm">Cancelar</button>
            <button type="submit" disabled={salvando} className="btn-primario h-11 px-6 text-sm">
              <IconeCheck tamanho={16} />{salvando ? "Salvando…" : "Salvar resultado"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

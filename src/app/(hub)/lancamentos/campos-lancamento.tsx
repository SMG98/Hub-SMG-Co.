"use client";

import { useId, type RefObject } from "react";
import type { Lancamento } from "@/modules/financeiro/consultas";
import { IconeChevronBaixo, IconeSaida, IconeTendencia } from "../../_ui/icones";

type Opcao = { id: string; nome: string };
export type OpcoesLancamento = {
  categorias: Opcao[]; canais: Opcao[]; contas: Opcao[]; fornecedores: Opcao[]; meios: Opcao[];
};
export type TipoLancamento = "saida" | "entrada";

const rotulo = "mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.18em] text-nevoa/55";
const campo = "campo h-11 px-3.5 text-sm";

/** 1234.5 → "1.234,50" (como a pessoa digita). */
const numeroBR = (v?: number | null) =>
  v == null ? "" : v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Na edição, "Mais detalhes" já vem aberto quando há algo preenchido ali. */
const temDetalhes = (l?: Lancamento) => !!l && Boolean(
  l.refs || l.obs || l.link || l.naoFaturamento || l.pedidos != null || l.pares != null || l.amostraValor != null
  || (l.competencia && l.competencia !== l.data.slice(0, 7)),
);

/** Campos do lançamento, usados na janela de criar e na de editar (`inicial` = lançamento em edição). */
export function CamposLancamento({ opcoes, tipo, setTipo, data, setData, valorRef, inicial: l }: {
  opcoes: OpcoesLancamento;
  tipo: TipoLancamento; setTipo: (t: TipoLancamento) => void;
  data: string; setData: (d: string) => void;
  valorRef: RefObject<HTMLInputElement | null>;
  inicial?: Lancamento;
}) {
  const listaId = useId();
  const entrada = tipo === "entrada";
  // Lançamentos antigos podem não ter categoria/canal: a edição não obriga a preencher.
  const semCategoria = l?.tipo === "saida" && !l.categoriaId;
  const semCanal = l?.tipo === "entrada" && !l.canalId;

  return (
    <>
      <input type="hidden" name="tipo" value={tipo} />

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
          <input ref={valorRef} name="valor" inputMode="decimal" autoComplete="off" required placeholder="0,00" defaultValue={numeroBR(l?.valor)}
            className="w-full bg-transparent text-4xl font-semibold tracking-tight tabular-nums text-creme outline-none placeholder:text-nevoa/25" />
        </span>
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label><span className={rotulo}>Data</span>
          <input type="date" name="data" required value={data} onChange={(e) => setData(e.target.value)} className={campo} />
        </label>
        <label><span className={rotulo}>Situação</span>
          <select name="status" defaultValue={l?.status ?? "pago"} className={campo}>
            <option value="pago">{entrada ? "Recebida" : "Paga"}</option>
            <option value="pendente">{entrada ? "A receber" : "A pagar"}</option>
          </select>
        </label>
        <label className="sm:col-span-2"><span className={rotulo}>Descrição</span>
          <input name="descricao" defaultValue={l?.descricao ?? ""} maxLength={200} autoComplete="off" className={campo}
            placeholder={entrada ? "ex.: Repasse semanal Shopee" : "ex.: ADS ML, Frete NS, DAS…"} />
        </label>

        {entrada ? (
          <label key="canal"><span className={rotulo}>Canal</span>
            <select name="canal" required={!semCanal} defaultValue={l?.canalId ?? ""} className={campo}>
              <option value="" disabled={!semCanal}>{semCanal ? "Sem canal" : "Escolha o canal"}</option>
              {opcoes.canais.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </label>
        ) : (
          <label key="categoria"><span className={rotulo}>Categoria</span>
            <select name="categoria" required={!semCategoria} defaultValue={l?.categoriaId ?? ""} className={campo}>
              <option value="" disabled={!semCategoria}>{semCategoria ? "Sem categoria" : "Escolha a categoria"}</option>
              {opcoes.categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </label>
        )}
        <label><span className={rotulo}>Conta</span>
          <select name="conta" defaultValue={l?.contaId ?? ""} className={campo}>
            <option value="">—</option>
            {opcoes.contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </label>
        <label><span className={rotulo}>Meio de pagamento</span>
          <select name="meio" defaultValue={l?.meioId ?? ""} className={campo}>
            <option value="">—</option>
            {opcoes.meios.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </label>
        <label><span className={rotulo}>Fornecedor</span>
          <input name="fornecedor" defaultValue={l?.fornecedor ?? ""} list={listaId} maxLength={120} autoComplete="off" className={campo}
            placeholder="Escolha ou digite um novo" />
          <datalist id={listaId}>
            {opcoes.fornecedores.map((f) => <option key={f.id} value={f.nome} />)}
          </datalist>
        </label>
      </div>

      <details open={temDetalhes(l)} className="detalhes group/det mt-5 rounded-xl ring-1 ring-white/[0.06]">
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-xs font-medium uppercase tracking-[0.18em] text-nevoa/60 transition hover:text-champanhe-claro">
          Mais detalhes (opcional)
          <IconeChevronBaixo tamanho={15} className="transition-transform duration-500 group-open/det:rotate-180" />
        </summary>
        <div className="grid gap-4 border-t border-white/[0.06] p-4 sm:grid-cols-2">
          <label><span className={rotulo}>Competência (mês)</span>
            <input type="month" name="competencia" defaultValue={l?.competencia ?? ""} className={campo} />
          </label>
          <label><span className={rotulo}>REFs de produto</span>
            <input name="refs" defaultValue={l?.refs ?? ""} autoComplete="off" className={campo} placeholder="ex.: 11.003, K100" />
          </label>
          <label><span className={rotulo}>Pedidos</span>
            <input name="pedidos" defaultValue={l?.pedidos ?? ""} inputMode="numeric" className={campo} placeholder="0" />
          </label>
          <label><span className={rotulo}>Pares</span>
            <input name="pares" defaultValue={l?.pares ?? ""} inputMode="numeric" className={campo} placeholder="0" />
          </label>
          <label><span className={rotulo}>Valor da amostra</span>
            <input name="amostraValor" defaultValue={numeroBR(l?.amostraValor)} inputMode="decimal" className={campo} placeholder="0,00" />
          </label>
          <label><span className={rotulo}>Link</span>
            <input name="link" defaultValue={l?.link ?? ""} type="url" className={campo} placeholder="https://…" />
          </label>
          <label className="sm:col-span-2"><span className={rotulo}>Observação</span>
            <textarea name="obs" defaultValue={l?.obs ?? ""} rows={2} maxLength={1000} className="campo px-3.5 py-2.5 text-sm" />
          </label>
          {entrada && (
            <label className="flex items-center gap-3 text-sm text-nevoa/80 sm:col-span-2">
              <input type="checkbox" name="naoFaturamento" defaultChecked={l?.naoFaturamento} className="size-4 accent-[#d8bd8a]" />
              Não é venda (ex.: resgate de aplicação). Não entra no faturamento.
            </label>
          )}
        </div>
      </details>
    </>
  );
}

"use client";

import { startTransition, useActionState, useRef, useState, type FormEvent } from "react";
import { IconeCheck, IconeChevronBaixo, IconeMais } from "../../../_ui/icones";
import { salvarPagamento, type EstadoPagamento } from "../actions";
import { Aviso, campo, Erro, hoje, Janela, rotulo, useJanela } from "./janela";

type Opcao = { id: string; nome: string };
export type OpcoesPagamento = { categorias: Opcao[]; contas: Opcao[]; fornecedores: Opcao[]; meios: Opcao[] };

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function lerValor(t: string) {
  let s = t.replace(/[R$\s]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return s && Number.isFinite(n) && n > 0 ? n : null;
}

/** Datas das parcelas, igual ao servidor (mesmo dia do mês ou a cada 30 dias). */
function datasParcelas(data: string, n: number, intervalo: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return [];
  const [a, m, d] = data.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    if (intervalo === "30") {
      const x = new Date(Date.UTC(a, m - 1, d + 30 * i));
      return x.toISOString().slice(0, 10);
    }
    const ultimo = new Date(Date.UTC(a, m + i, 0)).getUTCDate();
    return new Date(Date.UTC(a, m - 1 + i, Math.min(d, ultimo))).toISOString().slice(0, 10);
  });
}

const curta = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(2, 4)}`;

/** Botão "Novo pagamento" + janela. Salva como saída com fornecedor, na categoria Fornecedor. */
export function NovoPagamento({ opcoes, fornecedor = "", variante = "primario", rotuloBotao = "Novo pagamento" }: {
  opcoes: OpcoesPagamento; fornecedor?: string; variante?: "primario" | "contorno"; rotuloBotao?: string;
}) {
  const { ref: refJanela, fechando, abrir: abrirJanela, fechar } = useJanela();
  const formRef = useRef<HTMLFormElement>(null);
  const valorRef = useRef<HTMLInputElement>(null);
  const [data, setData] = useState("");
  const [valor, setValor] = useState("");
  const [parcelas, setParcelas] = useState(1);
  const [intervalo, setIntervalo] = useState("mensal");
  const [status, setStatus] = useState<"pago" | "pendente">("pago");
  const categoriaPadrao = opcoes.categorias.find((c) => c.nome.toLowerCase() === "fornecedor")?.id ?? "";

  const [estado, acao, salvando] = useActionState<EstadoPagamento, FormData>(async (anterior, dados) => {
    const r = await salvarPagamento(anterior, dados);
    if (r.salvos) {
      formRef.current?.reset();
      setValor(""); setParcelas(1);
      if (r.outro) valorRef.current?.focus();
      else fechar();
    }
    return r;
  }, {});

  function abrir() {
    if (!data) setData(hoje());
    abrirJanela();
    setTimeout(() => valorRef.current?.focus(), 60);
  }

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const dados = new FormData(e.currentTarget, submitter);
    startTransition(() => acao(dados));
  }

  const total = lerValor(valor);
  const datas = parcelas > 1 ? datasParcelas(data, parcelas, intervalo) : [];
  const hojeStr = hoje();
  const pendentes = status === "pendente" ? datas.length : datas.filter((d) => d > hojeStr).length;

  return (
    <>
      <button type="button" onClick={abrir}
        className={`${variante === "primario" ? "btn-primario h-12 px-6" : "btn-contorno h-11 px-5"} group/novo text-sm`}>
        <IconeMais tamanho={17} className="transition-transform duration-500 ease-[var(--ease-mola)] group-hover/novo:rotate-90" />
        {rotuloBotao}
      </button>

      <Janela refJanela={refJanela} fechando={fechando} fechar={fechar} sobretitulo="Fornecedores · Pagamento" titulo="Registrar" destaque="pagamento." idTitulo="novo-pagamento-titulo">
        <form ref={formRef} onSubmit={enviar}>
          <label className="mb-5 block"><span className={rotulo}>Fornecedor</span>
            <input name="fornecedor" list="lista-fornecedores-pag" maxLength={120} autoComplete="off" required
              defaultValue={fornecedor} className={campo} placeholder="Escolha ou digite um novo" />
            <datalist id="lista-fornecedores-pag">
              {opcoes.fornecedores.map((f) => <option key={f.id} value={f.nome} />)}
            </datalist>
          </label>

          <label className="mb-5 block">
            <span className={rotulo}>{parcelas > 1 ? "Valor total" : "Valor"}</span>
            <span className="valor-grande relative flex items-baseline gap-3 rounded-2xl px-5 py-4">
              <span className="shrink-0 whitespace-nowrap text-lg font-medium text-[#f3b08b]">− R$</span>
              <input ref={valorRef} name="valor" inputMode="decimal" autoComplete="off" required placeholder="0,00"
                value={valor} onChange={(e) => setValor(e.target.value)}
                className="w-full bg-transparent text-4xl font-semibold tracking-tight tabular-nums text-creme outline-none placeholder:text-nevoa/25" />
            </span>
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label><span className={rotulo}>{parcelas > 1 ? "1º vencimento" : status === "pago" ? "Pago em" : "Vence em"}</span>
              <input type="date" name="data" required value={data} onChange={(e) => setData(e.target.value)} className={campo} />
            </label>
            <label><span className={rotulo}>Situação</span>
              <select name="status" value={status} onChange={(e) => setStatus(e.target.value as "pago" | "pendente")} className={campo}>
                <option value="pago">Pago</option>
                <option value="pendente">A pagar</option>
              </select>
            </label>
            <label><span className={rotulo}>Parcelas</span>
              <select name="parcelas" value={parcelas} onChange={(e) => setParcelas(Number(e.target.value))} className={campo}>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n === 1 ? "À vista" : `${n}×`}</option>)}
              </select>
            </label>
            <label className={parcelas > 1 ? "" : "opacity-40"}><span className={rotulo}>Intervalo</span>
              <select name="intervalo" value={intervalo} onChange={(e) => setIntervalo(e.target.value)} disabled={parcelas === 1} className={campo}>
                <option value="mensal">Todo mês, mesmo dia</option>
                <option value="30">A cada 30 dias (30/60/90)</option>
              </select>
            </label>

            {datas.length > 0 && (
              <div className="entra rounded-xl bg-white/[0.03] px-4 py-3 text-xs text-nevoa/70 ring-1 ring-white/[0.06] sm:col-span-2">
                <p className="mb-1.5 font-medium text-creme/90">
                  {total ? `${parcelas}× de ${brl(Math.floor((total * 100) / parcelas) / 100)}` : `${parcelas} parcelas`}
                  {pendentes > 0 && <span className="ml-2 text-alerta">· {pendentes} ficam a pagar</span>}
                </p>
                <p className="tabular-nums">{datas.map(curta).join(" · ")}</p>
              </div>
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
            <label className="sm:col-span-2"><span className={rotulo}>Descrição</span>
              <input name="descricao" maxLength={200} autoComplete="off" className={campo} placeholder="ex.: Pedido 120 pares REF 11.003 (se vazio: Pagamento + nome)" />
            </label>
            <label><span className={rotulo}>REFs de produto</span>
              <input name="refs" autoComplete="off" className={campo} placeholder="ex.: 11.003, K100" />
            </label>
            <label><span className={rotulo}>Pares</span>
              <input name="pares" inputMode="numeric" className={campo} placeholder="0" />
            </label>
          </div>

          <details className="detalhes group/det mt-5 rounded-xl ring-1 ring-white/[0.06]">
            <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-xs font-medium uppercase tracking-[0.18em] text-nevoa/60 transition hover:text-champanhe-claro">
              Mais detalhes (opcional)
              <IconeChevronBaixo tamanho={15} className="transition-transform duration-500 group-open/det:rotate-180" />
            </summary>
            <div className="grid gap-4 border-t border-white/[0.06] p-4 sm:grid-cols-2">
              <label><span className={rotulo}>Categoria</span>
                <select name="categoria" defaultValue={categoriaPadrao} className={campo}>
                  {!categoriaPadrao && <option value="">Fornecedor</option>}
                  {opcoes.categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              </label>
              <label><span className={rotulo}>Link (nota, boleto…)</span>
                <input name="link" type="url" className={campo} placeholder="https://…" />
              </label>
              <label className="sm:col-span-2"><span className={rotulo}>Observação</span>
                <textarea name="obs" rows={2} maxLength={1000} className="campo px-3.5 py-2.5 text-sm" />
              </label>
            </div>
          </details>

          {!salvando && <Erro texto={estado.erro} />}

          <div className="mt-7 flex flex-wrap items-center justify-end gap-3">
            <button type="button" onClick={fechar} className="btn-contorno h-11 px-5 text-sm">Cancelar</button>
            <button name="depois" value="outro" disabled={salvando} className="btn-contorno h-11 px-5 text-sm">Salvar e lançar outro</button>
            <button name="depois" value="fechar" disabled={salvando} className="btn-primario h-11 px-6 text-sm">
              {salvando ? "Salvando…" : <><IconeCheck tamanho={16} />Salvar pagamento</>}
            </button>
          </div>
        </form>
      </Janela>
      <Aviso chave={estado.salvos} texto={estado.resumo} />
    </>
  );
}

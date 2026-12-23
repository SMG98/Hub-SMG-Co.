import Link from "next/link";
import { brl, dataBR, mesCurto } from "@/lib/formato";
import type { Lancamento } from "@/modules/financeiro/consultas";
import { BotaoPagar } from "./botao-pagar";
import { BotaoEditar } from "./editar-lancamento";

/**
 * Lista de lançamentos. `compacta` esconde colunas secundárias (para o Início).
 * O lápis de editar abre a janela do <EditorLancamentos> que envolve a página.
 */
export function TabelaLancamentos({ itens, compacta = false }: { itens: Lancamento[]; compacta?: boolean }) {
  if (!itens.length) return <p className="text-sm text-nevoa/60">Nenhum lançamento.</p>;
  const th = "px-3 pb-3 text-left text-[10px] font-semibold uppercase tracking-[0.2em] text-nevoa/45";
  const td = "px-3 py-3.5 align-top";
  return (
    <div className="-mx-6 overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="border-b border-white/[0.06]">
          <tr>
            <th className={`${th} pl-6`}>Data</th>
            <th className={th}>Descrição</th>
            <th className={th}>{compacta ? "Categoria" : "Categoria / canal"}</th>
            {!compacta && <th className={th}>Fornecedor</th>}
            {!compacta && <th className={th}>Conta · meio</th>}
            <th className={`${th} text-right`}>Valor</th>
            <th className="w-12 pb-3 pr-6"><span className="sr-only">Editar</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.04]">
          {itens.map((l, n) => {
            const entrada = l.tipo === "entrada";
            return (
              <tr key={l.id} className={`linha ${n < 24 ? "entra-suave" : ""}`} style={n < 24 ? ({ "--i": n } as React.CSSProperties) : undefined}>
                <td className={`${td} whitespace-nowrap pl-6 tabular-nums text-nevoa/60`}>{dataBR(l.data)}</td>
                <td className={td}>
                  <p className="text-creme/95">{l.descricao || <span className="text-nevoa/50">(sem descrição)</span>}</p>
                  {!compacta && (l.refs || l.obs || (l.competencia && l.competencia !== l.data.slice(0, 7))) && (
                    <p className="mt-1 text-xs text-nevoa/50">
                      {[l.refs && `REF ${l.refs}`,
                        l.competencia && l.competencia !== l.data.slice(0, 7) && `competência ${mesCurto(l.competencia)}`,
                        l.obs].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </td>
                <td className={`${td} whitespace-nowrap`}>
                  <span className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs ring-1 ${
                    entrada ? "bg-entrada/10 text-[#9cc8f6] ring-entrada/20" : "bg-saida/[0.08] text-[#f3b08b] ring-saida/20"}`}>
                    <i className={`size-1.5 shrink-0 rounded-full ${entrada ? "bg-entrada" : "bg-saida"}`} aria-hidden />
                    {entrada ? (l.canal ?? "Entrada") : (l.categoria ?? "Saída")}
                  </span>
                  {l.naoFaturamento && <span className="ml-2 rounded-full bg-white/[0.05] px-2 py-1 text-[10px] uppercase tracking-wider text-nevoa ring-1 ring-white/10">não é venda</span>}
                </td>
                {!compacta && (
                  <td className={`${td} text-nevoa/70`}>
                    {l.fornecedor && l.fornecedorId
                      ? <Link href={`/fornecedores?f=${l.fornecedorId}`} className="link-sutil">{l.fornecedor}</Link>
                      : "—"}
                  </td>
                )}
                {!compacta && <td className={`${td} whitespace-nowrap text-nevoa/70`}>{[l.conta, l.meio].filter(Boolean).join(" · ") || "—"}</td>}
                <td className={`${td} whitespace-nowrap text-right font-medium tabular-nums ${entrada ? "text-[#9cc8f6]" : ""}`}>
                  {entrada ? "+ " : "− "}{brl(l.valor)}
                  {l.status === "pendente" && (
                    <div className="mt-1.5 flex flex-col items-end gap-1.5">
                      <p className="flex items-center justify-end gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-alerta">
                        <i className="pulso size-1.5 rounded-full bg-alerta" />{entrada ? "a receber" : "a pagar"}
                      </p>
                      <BotaoPagar id={l.id} rotulo={entrada ? "Recebido" : "Pagar"} />
                    </div>
                  )}
                </td>
                <td className="py-2.5 pr-6 text-right align-top"><BotaoEditar lancamento={l} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

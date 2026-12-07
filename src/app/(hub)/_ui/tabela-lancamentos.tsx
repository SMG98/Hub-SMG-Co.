import { brl, dataBR, mesCurto } from "@/lib/formato";
import type { Lancamento } from "@/modules/financeiro/consultas";

/** Lista de lançamentos. `compacta` esconde colunas secundárias (para o Início). */
export function TabelaLancamentos({ itens, compacta = false }: { itens: Lancamento[]; compacta?: boolean }) {
  if (!itens.length) return <p className="text-sm text-nevoa/70">Nenhum lançamento.</p>;
  const th = "px-3 py-2 text-left text-xs font-medium uppercase tracking-wider text-nevoa/70";
  const td = "px-3 py-2.5 align-top";
  return (
    <div className="-mx-5 overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="border-b border-marinho-borda">
          <tr>
            <th className={`${th} pl-5`}>Data</th>
            <th className={th}>Descrição</th>
            <th className={th}>{compacta ? "Categoria" : "Categoria / canal"}</th>
            {!compacta && <th className={th}>Fornecedor</th>}
            {!compacta && <th className={th}>Conta · meio</th>}
            <th className={`${th} pr-5 text-right`}>Valor</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-marinho-borda/60">
          {itens.map((l) => {
            const entrada = l.tipo === "entrada";
            return (
              <tr key={l.id} className="hover:bg-marinho/40">
                <td className={`${td} whitespace-nowrap pl-5 tabular-nums text-nevoa`}>{dataBR(l.data)}</td>
                <td className={td}>
                  <p>{l.descricao || <span className="text-nevoa/60">(sem descrição)</span>}</p>
                  {!compacta && (l.refs || l.obs || (l.competencia && l.competencia !== l.data.slice(0, 7))) && (
                    <p className="mt-0.5 text-xs text-nevoa/60">
                      {[l.refs && `REF ${l.refs}`,
                        l.competencia && l.competencia !== l.data.slice(0, 7) && `competência ${mesCurto(l.competencia)}`,
                        l.obs].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </td>
                <td className={`${td} whitespace-nowrap`}>
                  <span className="inline-flex items-center gap-1.5">
                    <i className={`size-2 shrink-0 rounded-full ${entrada ? "bg-entrada" : "bg-saida"}`} aria-hidden />
                    {entrada ? (l.canal ?? "Entrada") : (l.categoria ?? "Saída")}
                  </span>
                  {l.naoFaturamento && <span className="ml-2 rounded bg-marinho px-1.5 py-0.5 text-[10px] uppercase text-nevoa">não é venda</span>}
                </td>
                {!compacta && <td className={`${td} text-nevoa`}>{l.fornecedor ?? "—"}</td>}
                {!compacta && <td className={`${td} whitespace-nowrap text-nevoa`}>{[l.conta, l.meio].filter(Boolean).join(" · ") || "—"}</td>}
                <td className={`${td} whitespace-nowrap pr-5 text-right tabular-nums`}>
                  {entrada ? "+ " : "− "}{brl(l.valor)}
                  {l.status === "pendente" && <p className="text-[10px] uppercase tracking-wider text-[#fbb315]">⏳ a pagar</p>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

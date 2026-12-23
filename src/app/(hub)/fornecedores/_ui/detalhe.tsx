import Link from "next/link";
import { notFound } from "next/navigation";
import { brl, brlCompacto, mesCurto, nomeMes } from "@/lib/formato";
import { listarLancamentos, opcoesDeFiltro } from "@/modules/financeiro/consultas";
import { fornecedorDetalhe } from "@/modules/financeiro/fornecedores";
import { IconeChevronEsq, IconeFornecedores, IconeLista, IconeMeses, IconeRelogio, IconeSaida } from "../../../_ui/icones";
import { Cartao, Indicador, SemLoja } from "../../_ui/basicos";
import { contexto } from "../../_ui/contexto";
import { EditorLancamentos } from "../../_ui/editar-lancamento";
import { TabelaLancamentos } from "../../_ui/tabela-lancamentos";
import { FormFornecedor } from "./form-fornecedor";
import { NovoPagamento } from "./novo-pagamento";

/** Página de um fornecedor (/fornecedores?f=<id>). */
export async function DetalheFornecedor({ id }: { id: string }) {
  const { loja } = await contexto();
  if (!loja) return <SemLoja />;
  const [f, lancs, opcoes] = await Promise.all([
    fornecedorDetalhe(loja.id, id),
    listarLancamentos(loja.id, { fornecedorId: id }, 500),
    opcoesDeFiltro(loja.id),
  ]);
  if (!f) notFound();
  const [nome, sufixo] = f.nome.split("|").map((x) => x.trim());
  const pendentes = lancs.filter((l) => l.status === "pendente").reverse();
  const pagos = lancs.filter((l) => l.status !== "pendente");
  const max = Math.max(1, ...f.porMes.map((m) => m.total));
  const mesAtual = f.hoje.slice(0, 7);

  return (
    <EditorLancamentos opcoes={opcoes}>
      <Link href="/fornecedores" className="link-seta entra mb-6 inline-flex! flex-row-reverse">
        Todos os fornecedores<IconeChevronEsq tamanho={13} />
      </Link>
      <header className="mb-10">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="entra mb-3 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.3em] text-champanhe">
              <span className="h-px w-6 bg-champanhe/60" />Fornecedor{f.ativo ? "" : " · inativo"}
            </p>
            <h1 className="overflow-hidden pb-1 font-display text-5xl leading-[1.05] tracking-tight sm:text-6xl">
              <span className="titulo-revela">{nome}{sufixo && <> <em className="texto-dourado pr-1">{sufixo}</em></>}</span>
            </h1>
            <p className="entra mt-3 max-w-2xl text-sm text-nevoa/70">
              {[f.cidade, f.contato].filter(Boolean).join(" · ") || "Sem cidade ou contato cadastrado."}
            </p>
          </div>
          <div className="entra flex flex-wrap items-center gap-3">
            <FormFornecedor fornecedor={{ id: f.id, nome: f.nome, cidade: f.cidade, contato: f.contato, obs: f.obs, ativo: f.ativo }} />
            <NovoPagamento opcoes={opcoes} fornecedor={f.nome} />
          </div>
        </div>
        <div className="fio-dourado fio-cresce mt-8" />
      </header>

      <div className="space-y-6">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <Indicador i={1} rotulo="Total pago" valor={f.totalPago} icone={<IconeSaida tamanho={16} />}
            detalhe={`${f.qtdPagos} pagamento${f.qtdPagos === 1 ? "" : "s"}${f.pares ? ` · ${f.pares.toLocaleString("pt-BR")} pares` : ""}`} />
          <Indicador i={2} rotulo="Pago este mês" valor={f.pagoMes} icone={<IconeMeses tamanho={16} />} detalhe={`em ${nomeMes(mesAtual)}`} />
          <Indicador i={3} rotulo="A pagar" valor={f.aPagar} icone={<IconeRelogio tamanho={16} />}
            detalhe={f.qtdPendentes ? `${f.qtdPendentes} parcela${f.qtdPendentes === 1 ? "" : "s"} em aberto` : "Nada em aberto"} />
          <Indicador i={4} rotulo="Vencido" valor={f.vencido} negativo={f.vencido > 0} icone={<IconeRelogio tamanho={16} />}
            detalhe={f.vencido ? "Já passou do vencimento" : "Nada atrasado"} />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <Cartao i={5} titulo="Pago mês a mês" sub="Últimos 12 meses" icone={<IconeMeses tamanho={16} />} className="lg:col-span-2">
            <div className="flex h-48 items-end gap-2">
              {f.porMes.map((m, n) => (
                <div key={m.mes} className="group/b flex h-full flex-1 flex-col items-center justify-end gap-2" title={`${mesCurto(m.mes)}: ${brl(m.total)}`}>
                  <span className="text-[10px] tabular-nums text-nevoa/0 transition-colors group-hover/b:text-champanhe-claro">{m.total ? brlCompacto(m.total) : ""}</span>
                  <div className={`barra-sobe w-full rounded-t-md transition-[filter] group-hover/b:brightness-125 ${m.mes === mesAtual
                    ? "bg-gradient-to-t from-champanhe-escuro to-champanhe-claro shadow-[0_0_18px_-4px_rgba(216,189,138,0.7)]"
                    : "bg-gradient-to-t from-saida/40 to-saida"}`}
                    style={{ height: `${m.total ? Math.max(3, (m.total / max) * 100) : 1}%`, animationDelay: `${200 + n * 45}ms` }} />
                  <span className={`text-[9px] uppercase tracking-wider ${m.mes === mesAtual ? "text-champanhe" : "text-nevoa/40"}`}>{mesCurto(m.mes).slice(0, 3)}</span>
                </div>
              ))}
            </div>
          </Cartao>

          <Cartao i={6} titulo="Ficha" icone={<IconeFornecedores tamanho={16} />}>
            <dl className="space-y-4 text-sm">
              <div><dt className="text-[10px] uppercase tracking-[0.18em] text-nevoa/45">Contato</dt><dd className="mt-1 break-words">{f.contato || "—"}</dd></div>
              <div><dt className="text-[10px] uppercase tracking-[0.18em] text-nevoa/45">Cidade</dt><dd className="mt-1">{f.cidade || "—"}</dd></div>
              <div><dt className="text-[10px] uppercase tracking-[0.18em] text-nevoa/45">REFs compradas</dt>
                <dd className="mt-1.5 flex flex-wrap gap-1.5">
                  {f.refs ? f.refs.split(", ").map((r) => (
                    <Link key={r} href={`/lancamentos?q=${encodeURIComponent(r)}`}
                      className="rounded-full bg-white/[0.04] px-2.5 py-1 text-xs ring-1 ring-white/[0.08] transition hover:bg-champanhe/10 hover:text-champanhe-claro hover:ring-champanhe/40">{r}</Link>
                  )) : "—"}
                </dd></div>
              {f.obs && <div><dt className="text-[10px] uppercase tracking-[0.18em] text-nevoa/45">Observação</dt><dd className="mt-1 whitespace-pre-line text-nevoa/80">{f.obs}</dd></div>}
            </dl>
          </Cartao>
        </div>

        {pendentes.length > 0 && (
          <Cartao i={7} titulo="A pagar" sub="Do vencimento mais próximo ao mais distante" icone={<IconeRelogio tamanho={16} />}>
            <TabelaLancamentos itens={pendentes} />
          </Cartao>
        )}

        <Cartao i={8} titulo="Pagamentos" sub={`${pagos.length} lançamento${pagos.length === 1 ? "" : "s"}`} icone={<IconeLista tamanho={16} />}>
          <TabelaLancamentos itens={pagos} />
        </Cartao>
      </div>
    </EditorLancamentos>
  );
}

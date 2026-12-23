import Link from "next/link";
import { Suspense } from "react";
import { brl, dataBR, mesCurto, nomeMes } from "@/lib/formato";
import { listarLancamentos, opcoesDeFiltro } from "@/modules/financeiro/consultas";
import { painelFornecedores, type PainelFornecedores } from "@/modules/financeiro/fornecedores";
import { IconeCheck, IconeFornecedores, IconeLista, IconeRelogio, IconeSaida } from "../../_ui/icones";
import { Cartao, Carregando, Indicador, LinkSeta, SemLoja, Titulo, ordem } from "../_ui/basicos";
import { contexto } from "../_ui/contexto";
import { EditorLancamentos } from "../_ui/editar-lancamento";
import { Minigrafico } from "../_ui/minigrafico";
import { TabelaLancamentos } from "../_ui/tabela-lancamentos";
import { FormFornecedor } from "./_ui/form-fornecedor";
import { DetalheFornecedor } from "./_ui/detalhe";
import { NovoPagamento } from "./_ui/novo-pagamento";

export const metadata = { title: "Fornecedores · HUB SMG & Co." };

const uuid = (v: unknown) => (typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v) ? v : undefined);

export default function Fornecedores(props: PageProps<"/fornecedores">) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-[1280px] space-y-6"><Carregando altura="h-32" /><Carregando altura="h-36" /><Carregando /></div>}>
      {props.searchParams.then((sp) => {
        const id = uuid(Array.isArray(sp.f) ? sp.f[0] : sp.f);
        return id
          ? <div key={id} className="mx-auto max-w-[1280px]"><DetalheFornecedor id={id} /></div>
          : <Painel />;
      })}
    </Suspense>
  );
}

function Painel() {
  return (
    <div className="mx-auto max-w-[1280px]">
      <Titulo sobretitulo="Operação · Fornecedores" titulo="Quem faz a loja" destaque="girar."
        sub="Cada fornecedor com o que já foi pago, o que está a pagar e o que vence. Os pagamentos registrados aqui entram em Lançamentos, Início, Mês a mês, Relatórios e no Jarvis.">
        <Suspense fallback={null}><Botoes /></Suspense>
      </Titulo>
      <Suspense fallback={<div className="space-y-6"><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4"><Carregando altura="h-36" /><Carregando altura="h-36" /><Carregando altura="h-36" /><Carregando altura="h-36" /></div><Carregando /><Carregando /></div>}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Botoes() {
  const { loja } = await contexto();
  if (!loja) return null;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <FormFornecedor />
      <NovoPagamento opcoes={await opcoesDeFiltro(loja.id)} />
    </div>
  );
}

async function Conteudo() {
  const { loja } = await contexto();
  if (!loja) return <SemLoja />;
  const [painel, pendentes, recentes, opcoes] = await Promise.all([
    painelFornecedores(loja.id),
    listarLancamentos(loja.id, { comFornecedor: true, status: "pendente", tipo: "saida" }, 200),
    listarLancamentos(loja.id, { comFornecedor: true, status: "pago", tipo: "saida" }, 12),
    opcoesDeFiltro(loja.id),
  ]);
  const t = painel.totais;
  const vencidos = pendentes.filter((p) => p.data < painel.hoje).length;

  return (
    <EditorLancamentos opcoes={opcoes}><div className="space-y-6">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <Indicador i={1} rotulo="Pago este mês" valor={t.pagoMes} icone={<IconeSaida tamanho={16} />}
          detalhe={`em ${nomeMes(painel.mes)}`} />
        <Indicador i={2} rotulo="A pagar" valor={t.aPagar} icone={<IconeRelogio tamanho={16} />}
          detalhe={<span className="inline-flex items-center gap-2">
            {pendentes.length > 0 && <i className="pulso size-1.5 rounded-full bg-alerta" />}
            {pendentes.length} parcela{pendentes.length === 1 ? "" : "s"} de {t.comPendencia} fornecedor{t.comPendencia === 1 ? "" : "es"}
          </span>} />
        <Indicador i={3} rotulo="Vencido" valor={t.vencido} negativo={t.vencido > 0} icone={<IconeRelogio tamanho={16} />}
          detalhe={vencidos ? `${vencidos} conta${vencidos === 1 ? "" : "s"} com vencimento passado` : "Nada atrasado"} />
        <Indicador i={4} rotulo="Fornecedores ativos" valor={t.ativos} formato="inteiro" icone={<IconeFornecedores tamanho={16} />}
          detalhe={`${brl(t.totalPago)} pagos desde o início`} />
      </div>

      <Cartao i={5} titulo="Contas a pagar" sub={pendentes.length ? "Da mais próxima à mais distante. Clique em Pagar para dar baixa." : undefined}
        icone={<IconeRelogio tamanho={16} />}
        acao={pendentes.length ? <LinkSeta href="/lancamentos?status=pendente">Todas as contas</LinkSeta> : undefined}>
        {pendentes.length
          ? <TabelaLancamentos itens={[...pendentes].reverse()} />
          : <p className="flex items-center gap-2 text-sm text-nevoa/70"><IconeCheck tamanho={15} className="text-emerald-300" />Nenhum fornecedor a pagar.</p>}
      </Cartao>

      <Grade painel={painel} />

      <Cartao i={7} titulo="Últimos pagamentos" sub="Pagamentos a fornecedores já feitos, mais recentes primeiro." icone={<IconeLista tamanho={16} />}>
        <TabelaLancamentos itens={recentes} />
      </Cartao>
    </div></EditorLancamentos>
  );
}

/** Um cartão por fornecedor, com o minigráfico dos últimos 6 meses pagos. */
function Grade({ painel }: { painel: PainelFornecedores }) {
  if (!painel.fornecedores.length) {
    return <Cartao i={6}><p className="text-sm text-nevoa/70">Nenhum fornecedor cadastrado ainda. Use “Novo fornecedor” ou registre um pagamento.</p></Cartao>;
  }
  return (
    <section>
      <h2 className="entra mb-4 px-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-nevoa/60" style={ordem(6)}>
        Fornecedores <span className="ml-2 text-nevoa/35">{painel.fornecedores.length}</span>
      </h2>
      <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {painel.fornecedores.map((f, n) => {
          const [nome, sufixo] = f.nome.split("|").map((x) => x.trim());
          return (
            <li key={f.id} className="entra" style={ordem(6 + Math.min(n, 9))}>
              <Link href={`/fornecedores?f=${f.id}`}
                className={`cartao cartao-elevavel group/f flex h-full flex-col p-5 ${f.ativo ? "" : "opacity-55"}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-display text-2xl leading-tight transition-colors group-hover/f:text-champanhe-claro">{nome}</p>
                    <p className="mt-0.5 truncate text-xs text-nevoa/50">
                      {[sufixo, f.cidade].filter(Boolean).join(" · ") || "sem cidade"}
                      {!f.ativo && " · inativo"}
                    </p>
                  </div>
                  {f.vencido > 0 ? (
                    <span className="shrink-0 rounded-full bg-negativo/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-negativo ring-1 ring-negativo/25">vencido</span>
                  ) : f.aPagar > 0 ? (
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-alerta/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-alerta ring-1 ring-alerta/25">
                      <i className="pulso size-1.5 rounded-full bg-alerta" />a pagar
                    </span>
                  ) : null}
                </div>

                <div className="mt-4 -mx-1 opacity-80 transition-opacity group-hover/f:opacity-100">
                  {f.serie.some((v) => v > 0)
                    ? <Minigrafico id={`f-${f.id}`} valores={f.serie} destaque={f.serie.length - 1} altura={60} />
                    : <div className="flex h-[60px] items-center text-xs text-nevoa/35">sem pagamentos nos últimos 6 meses</div>}
                  <div className="mt-1 flex justify-between text-[9px] uppercase tracking-wider text-nevoa/35">
                    <span>{mesCurto(painel.meses[0])}</span><span>{mesCurto(painel.meses.at(-1)!)}</span>
                  </div>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-white/[0.06] pt-4 text-xs">
                  <div><dt className="text-nevoa/45">Total pago</dt><dd className="mt-0.5 text-base font-semibold tabular-nums text-creme">{brl(f.totalPago)}</dd></div>
                  <div><dt className="text-nevoa/45">A pagar</dt>
                    <dd className={`mt-0.5 text-base font-semibold tabular-nums ${f.aPagar ? "text-alerta" : "text-nevoa/40"}`}>{f.aPagar ? brl(f.aPagar) : "—"}</dd></div>
                  <div><dt className="text-nevoa/45">Último pagamento</dt><dd className="mt-0.5 tabular-nums text-nevoa/80">{f.ultimoPagamento ? dataBR(f.ultimoPagamento) : "—"}</dd></div>
                  <div><dt className="text-nevoa/45">{f.proximoVencimento ? "Próximo vencimento" : "Pares"}</dt>
                    <dd className="mt-0.5 tabular-nums text-nevoa/80">{f.proximoVencimento ? dataBR(f.proximoVencimento) : f.pares || "—"}</dd></div>
                </dl>
                {f.refs && <p className="mt-3 truncate text-[11px] text-nevoa/45">REF {f.refs}</p>}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

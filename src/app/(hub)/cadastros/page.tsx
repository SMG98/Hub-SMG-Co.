import Link from "next/link";
import { Suspense } from "react";
import { brl, dataBR, mesCurto } from "@/lib/formato";
import { cadastrosComUso } from "@/modules/financeiro/consultas";
import { IconeCaixa, IconeCanal, IconeCartao, IconeCarteira, IconeEtiqueta, IconeFornecedores, IconeRepetir } from "../../_ui/icones";
import { Cartao, Carregando, SemLoja, Titulo } from "../_ui/basicos";
import { contexto } from "../_ui/contexto";

export const metadata = { title: "Cadastros · HUB SMG & Co." };

export default function Cadastros() {
  return (
    <div className="mx-auto max-w-[1280px]">
      <Titulo sobretitulo="Financeiro · Cadastros" titulo="A base de" destaque="tudo."
        sub="Categorias, canais, contas, fornecedores, produtos e despesas fixas. Por enquanto só para consulta; editar vem na próxima etapa." />
      <Suspense fallback={<div className="grid gap-6 lg:grid-cols-2"><Carregando /><Carregando /><Carregando /><Carregando /></div>}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

type Linha = { id: string; nome: string; qtd: number; total: number; ativo: boolean };

/** Tabela de um cadastro: nome, quantos lançamentos e quanto somam. */
function Lista({ itens, filtro, rotuloTotal = "Total", link }: { itens: Linha[]; filtro?: string; rotuloTotal?: string; link?: (id: string) => string }) {
  return (
    <ul className="divide-y divide-white/[0.04] text-sm">
      <li className="flex justify-between pb-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-nevoa/45">
        <span>Nome</span><span>{rotuloTotal}</span>
      </li>
      {itens.map((i, n) => {
        const nome = link
          ? <Link href={link(i.id)} className="link-sutil">{i.nome}</Link>
          : filtro && i.qtd
            ? <Link href={`/lancamentos?${filtro}=${i.id}`} className="link-sutil">{i.nome}</Link>
            : i.nome;
        return (
          <li key={i.id} className={`entra-suave -mx-3 flex items-baseline justify-between gap-4 rounded-lg px-3 py-2.5 transition-colors hover:bg-white/[0.025] ${i.qtd ? "" : "text-nevoa/40"}`}
            style={{ "--i": n } as React.CSSProperties}>
            <span>{nome}{!i.ativo && <span className="ml-2 rounded-full bg-white/[0.05] px-2 py-0.5 text-[10px] uppercase tracking-wider">inativo</span>}</span>
            <span className="shrink-0 text-right tabular-nums">
              {i.qtd ? <>{brl(i.total)} <span className="ml-1.5 rounded-full bg-white/[0.04] px-1.5 py-0.5 text-[10px] text-nevoa/60">{i.qtd}×</span></> : <span className="text-xs">sem uso</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

async function Conteudo() {
  const { loja } = await contexto();
  if (!loja) return <SemLoja />;
  const c = await cadastrosComUso(loja.id);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Cartao i={1} titulo="Categorias de saída" sub={`${c.categorias.length} cadastrado${c.categorias.length === 1 ? "" : "s"}`} icone={<IconeEtiqueta tamanho={16} />} elevavel>
        <Lista itens={c.categorias} filtro="categoria" rotuloTotal="Pago" />
      </Cartao>

      <div className="space-y-6">
        <Cartao i={2} titulo="Canais de venda" sub={`${c.canais.length} cadastrado${c.canais.length === 1 ? "" : "s"}`} icone={<IconeCanal tamanho={16} />} elevavel>
          <Lista itens={c.canais} filtro="canal" rotuloTotal="Faturado" />
        </Cartao>
        <Cartao i={3} titulo="Fornecedores" sub={`${c.fornecedores.length} cadastrado${c.fornecedores.length === 1 ? "" : "s"}`} icone={<IconeFornecedores tamanho={16} />} elevavel>
          <Lista itens={c.fornecedores} rotuloTotal="Pago" link={(id) => `/fornecedores?f=${id}`} />
          <p className="mt-4 border-t border-white/[0.06] pt-4 text-xs text-nevoa/50">
            Cadastrar, editar e registrar pagamentos: <Link href="/fornecedores" className="link-sutil text-champanhe-claro">Fornecedores</Link>.
          </p>
        </Cartao>
      </div>

      <Cartao i={4} titulo="Contas" sub={`${c.contas.length} cadastrado${c.contas.length === 1 ? "" : "s"}`} icone={<IconeCarteira tamanho={16} />} elevavel>
        <Lista itens={c.contas} filtro="conta" rotuloTotal="Movimentado" />
      </Cartao>
      <Cartao i={5} titulo="Meios de pagamento" sub={`${c.meios.length} cadastrado${c.meios.length === 1 ? "" : "s"}`} icone={<IconeCartao tamanho={16} />} elevavel>
        <Lista itens={c.meios} rotuloTotal="Movimentado" />
      </Cartao>

      <Cartao i={6} titulo="Despesas recorrentes" sub={`${c.recorrencias.length} cadastrado${c.recorrencias.length === 1 ? "" : "s"}`} icone={<IconeRepetir tamanho={16} />} className="lg:col-span-2">
        {c.recorrencias.length ? (
          <ul className="divide-y divide-white/[0.04] text-sm">
            {c.recorrencias.map((r, n) => (
              <li key={r.id} className="entra-suave -mx-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-lg px-3 py-3 transition-colors hover:bg-white/[0.025]"
                style={{ "--i": n } as React.CSSProperties}>
                <span>
                  <span className="font-medium">{r.descricao}</span>
                  <span className="ml-2 text-xs text-nevoa/50">
                    {r.categoria ?? "sem categoria"}
                    {r.inicio && ` · desde ${mesCurto(r.inicio)}`}
                    {r.ultimoMes && ` · último lançado ${mesCurto(r.ultimoMes)}`}
                    {` · ${r.qtd} lançamento${r.qtd === 1 ? "" : "s"}`}
                  </span>
                </span>
                <span className="font-display text-xl tabular-nums text-champanhe-claro">{brl(r.valor)}<span className="font-sans text-xs text-nevoa/50">/mês</span></span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-nevoa/70">Nenhuma despesa recorrente cadastrada.</p>}
        <p className="mt-4 border-t border-white/[0.06] pt-4 text-xs text-nevoa/50">
          Vieram do painel antigo pelo que já foi lançado. O histórico mês a mês fica em Lançamentos › Despesas recorrentes.
        </p>
      </Cartao>

      <Cartao i={7} titulo="Produtos (REF)" sub={`${c.produtos.length} cadastrado${c.produtos.length === 1 ? "" : "s"}`} icone={<IconeCaixa tamanho={16} />} className="lg:col-span-2">
        <ul className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {c.produtos.map((p, n) => (
            <li key={p.id} className="entra-suave" style={{ "--i": n } as React.CSSProperties}>
              <Link href={`/lancamentos?q=${encodeURIComponent(p.ref)}`}
                className="group/ref flex items-center justify-between gap-4 rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3 transition duration-300 hover:-translate-y-0.5 hover:border-champanhe/40 hover:bg-champanhe/[0.05]">
                <span className="font-display text-xl transition-colors group-hover/ref:text-champanhe-claro">REF {p.ref}</span>
                <span className="text-right text-xs leading-relaxed text-nevoa/55">
                {p.fornecedores ?? "sem fornecedor"} · {p.qtd} lançamento{p.qtd === 1 ? "" : "s"}
                  {p.ultima && <><br />último {dataBR(p.ultima)}</>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Cartao>
    </div>
  );
}

import Link from "next/link";
import { Suspense } from "react";
import { brl, mesCurto, nomeMesTitulo } from "@/lib/formato";
import {
  entradasPorCanal, resumoPorMes, saidasCategoriaPorMes, saidasPorCategoria, totais,
} from "@/modules/financeiro/consultas";
import { IconeBalanca, IconeCanal, IconeEtiqueta, IconeMeses, IconeSaida, IconeTendencia } from "../../_ui/icones";
import { Cartao, Carregando, Indicador, SemLoja, Titulo } from "../_ui/basicos";
import { Barras } from "../_ui/barras";
import { contexto } from "../_ui/contexto";
import { GraficoMensal } from "../_ui/grafico-mensal";

export const metadata = { title: "Mês a mês · HUB SMG & Co." };

export default function Meses() {
  return (
    <div className="mx-auto max-w-[1280px]">
      <Titulo sobretitulo="Financeiro · Mês a mês" titulo="A história de" destaque="cada mês."
        sub="Como cada mês fechou, a margem de cada um e para onde foi o dinheiro ao longo do tempo." />
      <Suspense fallback={<div className="space-y-6"><Carregando altura="h-28" /><Carregando /><Carregando altura="h-96" /></div>}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

const pct = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
const neg = (v: number) => (v < 0 ? "text-negativo" : "");

async function Conteudo() {
  const { loja } = await contexto();
  if (!loja) return <SemLoja />;
  const [porMes, geral, matriz, categorias, canais] = await Promise.all([
    resumoPorMes(loja.id),
    totais(loja.id),
    saidasCategoriaPorMes(loja.id),
    saidasPorCategoria(loja.id),
    entradasPorCanal(loja.id),
  ]);
  if (!porMes.length) return <SemLoja />;

  const th = "px-3 pb-3 text-right text-[10px] font-semibold uppercase tracking-[0.18em] text-nevoa/45";
  const td = "px-3 py-3.5 text-right tabular-nums";

  // Matriz categoria × mês: tom mais forte = mais gasto (uma cor só, do claro ao escuro).
  const celula = new Map(matriz.map((m) => [`${m.categoria}|${m.mes}`, m.total]));
  const maxCel = Math.max(...matriz.map((m) => m.total));

  return (
    <div className="space-y-6">
      <div className="grid gap-5 sm:grid-cols-3">
        <Indicador i={1} rotulo="Faturamento no período" valor={geral.faturamento} icone={<IconeTendencia tamanho={16} />}
          detalhe={`${porMes.length} meses, de ${mesCurto(porMes[0].mes)} a ${mesCurto(porMes.at(-1)!.mes)}`} />
        <Indicador i={2} rotulo="Saídas pagas no período" valor={geral.saidasPagas} icone={<IconeSaida tamanho={16} />}
          detalhe={geral.aPagar ? `e mais ${brl(geral.aPagar)} a pagar` : "nada pendente"} />
        <Indicador i={3} rotulo="Resultado do período" valor={geral.resultado} negativo={geral.resultado < 0} icone={<IconeBalanca tamanho={16} />}
          detalhe={geral.faturamento ? `margem de ${pct((geral.resultado / geral.faturamento) * 100)}` : "sem faturamento"} />
      </div>

      <Cartao i={4} titulo="Faturamento × saídas" sub="Passe o mouse sobre um mês para ver o detalhe" icone={<IconeMeses tamanho={16} />}>
        <GraficoMensal largura={1000} altura={280} dados={porMes.map((p) => ({
          mes: p.mes, rotulo: mesCurto(p.mes), faturamento: p.faturamento, saidas: p.saidasPagas, resultado: p.resultado,
        }))} />
      </Cartao>

      <Cartao i={5} titulo="Resultado de cada mês" sub="Clique no mês para abrir o painel dele" icone={<IconeBalanca tamanho={16} />}>
        <div className="-mx-6 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-white/[0.06]">
              <tr>
                <th className={`${th} pl-6 text-left!`}>Mês</th>
                <th className={th}>Faturamento</th>
                <th className={th}>Saídas pagas</th>
                <th className={th}>Resultado</th>
                <th className={th}>Margem</th>
                <th className={th} title="Entradas que não são venda, como resgate de aplicação">Outras entradas</th>
                <th className={`${th} pr-6`}>A pagar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {porMes.map((m, n) => (
                <tr key={m.mes} className="linha entra-suave" style={{ "--i": n } as React.CSSProperties}>
                  <td className="px-3 py-3.5 pl-6">
                    <Link href={`/?mes=${m.mes}`} className="link-sutil font-medium">{nomeMesTitulo(m.mes)}</Link>
                  </td>
                  <td className={td}>{brl(m.faturamento)}</td>
                  <td className={td}>{brl(m.saidasPagas)}</td>
                  <td className={`${td} font-medium ${neg(m.resultado)}`}>{brl(m.resultado)}</td>
                  <td className={`${td} ${neg(m.resultado)}`}>{m.faturamento ? pct((m.resultado / m.faturamento) * 100) : "—"}</td>
                  <td className={`${td} text-nevoa`}>{m.naoFaturamento ? brl(m.naoFaturamento) : "—"}</td>
                  <td className={`${td} pr-6 text-nevoa`}>{m.aPagar ? brl(m.aPagar) : "—"}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t border-champanhe/30 bg-champanhe/[0.04] font-semibold">
              <tr>
                <td className="px-3 py-4 pl-6 font-display text-lg font-normal text-champanhe-claro">Total</td>
                <td className={td}>{brl(geral.faturamento)}</td>
                <td className={td}>{brl(geral.saidasPagas)}</td>
                <td className={`${td} ${neg(geral.resultado)}`}>{brl(geral.resultado)}</td>
                <td className={`${td} ${neg(geral.resultado)}`}>{geral.faturamento ? pct((geral.resultado / geral.faturamento) * 100) : "—"}</td>
                <td className={td}>{geral.naoFaturamento ? brl(geral.naoFaturamento) : "—"}</td>
                <td className={`${td} pr-6`}>{geral.aPagar ? brl(geral.aPagar) : "—"}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="mt-4 text-xs text-nevoa/55">
          Resultado = faturamento − saídas pagas. Contando também as outras entradas (caixa), o resultado do período é{" "}
          <span className={neg(geral.resultadoCaixa)}>{brl(geral.resultadoCaixa)}</span>.
        </p>
      </Cartao>

      <Cartao i={6} titulo="Saídas por categoria, mês a mês" sub="Mapa de calor: quanto mais forte, maior o gasto" icone={<IconeEtiqueta tamanho={16} />}>
        <div className="-mx-6 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-white/[0.06]">
              <tr>
                <th className={`${th} pl-6 text-left!`}>Categoria</th>
                {porMes.map((m) => <th key={m.mes} className={th}>{mesCurto(m.mes)}</th>)}
                <th className={`${th} pr-6`}>Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {categorias.map((c, n) => (
                <tr key={c.nome} className="linha entra-suave" style={{ "--i": n } as React.CSSProperties}>
                  <td className="whitespace-nowrap px-3 py-2 pl-6">
                    {c.id
                      ? <Link href={`/lancamentos?categoria=${c.id}`} className="link-sutil">{c.nome}</Link>
                      : c.nome}
                  </td>
                  {porMes.map((m) => {
                    const v = celula.get(`${c.nome}|${m.mes}`) ?? 0;
                    return (
                      <td key={m.mes} className="px-1 py-1 text-right tabular-nums" title={`${c.nome}, ${mesCurto(m.mes)}: ${brl(v)}`}>
                        <span className="block rounded-md px-2 py-1.5 transition-transform duration-300 hover:scale-110 hover:ring-1 hover:ring-champanhe/50"
                          style={v ? { background: `rgba(231, 102, 36, ${0.08 + 0.62 * Math.sqrt(v / maxCel)})` } : undefined}>
                          {v ? brl(v).replace("R$", "").trim() : <span className="text-nevoa/30">—</span>}
                        </span>
                      </td>
                    );
                  })}
                  <td className="px-3 py-2 pr-6 text-right font-medium tabular-nums">{brl(c.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-xs text-nevoa/55">Valores em R$. Quanto mais forte a cor, maior o gasto. Clique na categoria para ver os lançamentos.</p>
      </Cartao>

      <div className="grid gap-6 lg:grid-cols-2">
        <Cartao i={7} titulo="Saídas no período, por categoria" icone={<IconeEtiqueta tamanho={16} />}>
          <Barras itens={categorias.map((c) => ({ ...c, href: c.id ? `/lancamentos?categoria=${c.id}` : undefined }))} />
        </Cartao>
        <Cartao i={8} titulo="Faturamento no período, por canal" icone={<IconeCanal tamanho={16} />}>
          <Barras cor="entrada" itens={canais.map((c) => ({ ...c, href: c.id ? `/lancamentos?canal=${c.id}` : undefined }))} />
        </Cartao>
      </div>
    </div>
  );
}

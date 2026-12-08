import Link from "next/link";
import { Suspense } from "react";
import { brl, mesCurto, nomeMesTitulo } from "@/lib/formato";
import {
  entradasPorCanal, resumoPorMes, saidasCategoriaPorMes, saidasPorCategoria, totais,
} from "@/modules/financeiro/consultas";
import { Cartao, Carregando, SemLoja, Titulo } from "../_ui/basicos";
import { Barras } from "../_ui/barras";
import { contexto } from "../_ui/contexto";
import { GraficoMensal } from "../_ui/grafico-mensal";

export const metadata = { title: "Mês a mês · HUB SMG & Co." };

export default function Meses() {
  return (
    <div className="mx-auto max-w-6xl">
      <Titulo titulo="Mês a mês" sub="Como cada mês fechou e para onde foi o dinheiro." />
      <Suspense fallback={<div className="space-y-6"><Carregando /><Carregando altura="h-96" /></div>}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

const pct = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
const neg = (v: number) => (v < 0 ? "text-[#f18a59]" : "");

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

  const th = "px-3 py-2 text-right text-xs font-medium uppercase tracking-wider text-nevoa/70";
  const td = "px-3 py-2.5 text-right tabular-nums";

  // Matriz categoria × mês: tom mais forte = mais gasto (uma cor só, do claro ao escuro).
  const celula = new Map(matriz.map((m) => [`${m.categoria}|${m.mes}`, m.total]));
  const maxCel = Math.max(...matriz.map((m) => m.total));

  return (
    <div className="space-y-6">
      <Cartao titulo="Faturamento × saídas">
        <GraficoMensal largura={1000} altura={280} dados={porMes.map((p) => ({
          mes: p.mes, rotulo: mesCurto(p.mes), faturamento: p.faturamento, saidas: p.saidasPagas, resultado: p.resultado,
        }))} />
      </Cartao>

      <Cartao titulo="Resultado de cada mês">
        <div className="-mx-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-marinho-borda">
              <tr>
                <th className={`${th} pl-5 text-left`}>Mês</th>
                <th className={th}>Faturamento</th>
                <th className={th}>Saídas pagas</th>
                <th className={th}>Resultado</th>
                <th className={th}>Margem</th>
                <th className={th} title="Entradas que não são venda, como resgate de aplicação">Outras entradas</th>
                <th className={`${th} pr-5`}>A pagar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-marinho-borda/60">
              {porMes.map((m) => (
                <tr key={m.mes} className="hover:bg-marinho/40">
                  <td className="px-3 py-2.5 pl-5">
                    <Link href={`/?mes=${m.mes}`} className="hover:underline">{nomeMesTitulo(m.mes)}</Link>
                  </td>
                  <td className={td}>{brl(m.faturamento)}</td>
                  <td className={td}>{brl(m.saidasPagas)}</td>
                  <td className={`${td} font-medium ${neg(m.resultado)}`}>{brl(m.resultado)}</td>
                  <td className={`${td} ${neg(m.resultado)}`}>{m.faturamento ? pct((m.resultado / m.faturamento) * 100) : "—"}</td>
                  <td className={`${td} text-nevoa`}>{m.naoFaturamento ? brl(m.naoFaturamento) : "—"}</td>
                  <td className={`${td} pr-5 text-nevoa`}>{m.aPagar ? brl(m.aPagar) : "—"}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-marinho-borda font-semibold">
              <tr>
                <td className="px-3 py-2.5 pl-5">Total</td>
                <td className={td}>{brl(geral.faturamento)}</td>
                <td className={td}>{brl(geral.saidasPagas)}</td>
                <td className={`${td} ${neg(geral.resultado)}`}>{brl(geral.resultado)}</td>
                <td className={`${td} ${neg(geral.resultado)}`}>{geral.faturamento ? pct((geral.resultado / geral.faturamento) * 100) : "—"}</td>
                <td className={td}>{geral.naoFaturamento ? brl(geral.naoFaturamento) : "—"}</td>
                <td className={`${td} pr-5`}>{geral.aPagar ? brl(geral.aPagar) : "—"}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="mt-3 text-xs text-nevoa/70">
          Resultado = faturamento − saídas pagas. Contando também as outras entradas (caixa), o resultado do período é{" "}
          <span className={neg(geral.resultadoCaixa)}>{brl(geral.resultadoCaixa)}</span>.
        </p>
      </Cartao>

      <Cartao titulo="Saídas por categoria, mês a mês">
        <div className="-mx-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-marinho-borda">
              <tr>
                <th className={`${th} pl-5 text-left`}>Categoria</th>
                {porMes.map((m) => <th key={m.mes} className={th}>{mesCurto(m.mes)}</th>)}
                <th className={`${th} pr-5`}>Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-marinho-borda/60">
              {categorias.map((c) => (
                <tr key={c.nome}>
                  <td className="px-3 py-2 pl-5">
                    {c.id
                      ? <Link href={`/lancamentos?categoria=${c.id}`} className="hover:underline">{c.nome}</Link>
                      : c.nome}
                  </td>
                  {porMes.map((m) => {
                    const v = celula.get(`${c.nome}|${m.mes}`) ?? 0;
                    return (
                      <td key={m.mes} className="px-1 py-1 text-right tabular-nums" title={`${c.nome}, ${mesCurto(m.mes)}: ${brl(v)}`}>
                        <span className="block rounded-md px-2 py-1"
                          style={v ? { background: `rgba(231, 102, 36, ${0.08 + 0.62 * Math.sqrt(v / maxCel)})` } : undefined}>
                          {v ? brl(v).replace("R$", "").trim() : <span className="text-nevoa/30">—</span>}
                        </span>
                      </td>
                    );
                  })}
                  <td className="px-3 py-2 pr-5 text-right font-medium tabular-nums">{brl(c.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-nevoa/70">Valores em R$. Quanto mais forte a cor, maior o gasto. Clique na categoria para ver os lançamentos.</p>
      </Cartao>

      <div className="grid gap-6 lg:grid-cols-2">
        <Cartao titulo="Saídas no período, por categoria">
          <Barras itens={categorias.map((c) => ({ ...c, href: c.id ? `/lancamentos?categoria=${c.id}` : undefined }))} />
        </Cartao>
        <Cartao titulo="Faturamento no período, por canal">
          <Barras cor="entrada" itens={canais.map((c) => ({ ...c, href: c.id ? `/lancamentos?canal=${c.id}` : undefined }))} />
        </Cartao>
      </div>
    </div>
  );
}

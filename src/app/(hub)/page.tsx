import Link from "next/link";
import { Suspense } from "react";
import { brl, mesAnterior, mesCurto, nomeMes, nomeMesTitulo } from "@/lib/formato";
import {
  entradasPorCanal, listarLancamentos, mesesComDados, resumoPorMes, saidasPorCategoria, totais,
} from "@/modules/financeiro/consultas";
import { Cartao, Carregando, Indicador, SemLoja, Titulo, Variacao } from "./_ui/basicos";
import { Barras } from "./_ui/barras";
import { contexto } from "./_ui/contexto";
import { GraficoMensal } from "./_ui/grafico-mensal";
import { escolherMes } from "./_ui/mes";
import { SeletorMes } from "./_ui/seletor-mes";
import { TabelaLancamentos } from "./_ui/tabela-lancamentos";

export default function Inicio(props: PageProps<"/">) {
  return (
    <div className="mx-auto max-w-6xl">
      <Suspense fallback={<div className="space-y-6"><Carregando altura="h-16" /><Carregando altura="h-28" /><Carregando /></div>}>
        <Painel searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Painel({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const { usuario, loja } = await contexto();
  if (!loja) return <SemLoja />;
  const meses = await mesesComDados(loja.id);
  if (!meses.length) return <SemLoja />;
  const mes = escolherMes((await searchParams).mes, meses);
  const ant = mesAnterior(mes);

  const [doMes, doAnterior, geral, porMes, categorias, canais, ultimos, pendentes] = await Promise.all([
    totais(loja.id, mes),
    totais(loja.id, ant),
    totais(loja.id),
    resumoPorMes(loja.id),
    saidasPorCategoria(loja.id, mes),
    entradasPorCanal(loja.id, mes),
    listarLancamentos(loja.id, { mes }, 8),
    listarLancamentos(loja.id, { status: "pendente" }),
  ]);
  const rotAnt = mesCurto(ant);

  return (
    <div className="space-y-6">
      <Titulo titulo={`Olá, ${usuario.nome.split(" ")[0]}`} sub={<>{loja.nome} · {nomeMesTitulo(mes)}</>}>
        <SeletorMes meses={meses} atual={mes} base="/" />
      </Titulo>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Indicador rotulo="Faturamento" valor={doMes.faturamento}
          detalhe={<Variacao atual={doMes.faturamento} anterior={doAnterior.faturamento} rotulo={rotAnt} />} />
        <Indicador rotulo="Saídas pagas" valor={doMes.saidasPagas}
          detalhe={<Variacao atual={doMes.saidasPagas} anterior={doAnterior.saidasPagas} rotulo={rotAnt} />} />
        <Indicador rotulo="Resultado" valor={doMes.resultado} negativo={doMes.resultado < 0}
          detalhe={doMes.faturamento > 0
            ? <>margem de {((doMes.resultado / doMes.faturamento) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</>
            : "sem faturamento lançado no mês"} />
        <Indicador rotulo="A pagar" valor={geral.aPagar}
          detalhe={`${pendentes.length} conta${pendentes.length === 1 ? "" : "s"} pendente${pendentes.length === 1 ? "" : "s"}, todos os meses`} />
      </div>

      {doMes.naoFaturamento > 0 && (
        <p className="-mt-2 text-xs text-nevoa/70">
          Neste mês entraram também {brl(doMes.naoFaturamento)} que não são venda (ex.: resgate de aplicação).
          Eles contam no caixa, mas ficam fora do faturamento e do resultado.
        </p>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-5">
        <Cartao titulo="Faturamento × saídas" className="lg:col-span-3"
          acao={<Link href="/meses" className="text-xs text-nevoa hover:text-creme">Mês a mês →</Link>}>
          <GraficoMensal mesDestaque={mes} dados={porMes.map((p) => ({
            mes: p.mes, rotulo: mesCurto(p.mes), faturamento: p.faturamento, saidas: p.saidasPagas, resultado: p.resultado,
          }))} />
          <p className="mt-3 text-xs text-nevoa/70">
            Desde {nomeMes(porMes[0].mes)}: faturamento {brl(geral.faturamento)}, saídas {brl(geral.saidasPagas)},
            resultado <span className={geral.resultado < 0 ? "text-[#f18a59]" : ""}>{brl(geral.resultado)}</span>.
          </p>
        </Cartao>
        <Cartao titulo="Para onde foi o dinheiro" className="lg:col-span-2">
          <Barras vazio="Nenhuma saída paga neste mês."
            itens={categorias.map((c) => ({ ...c, href: c.id ? `/lancamentos?mes=${mes}&categoria=${c.id}` : undefined }))} />
        </Cartao>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-5">
        <Cartao titulo="De onde veio o dinheiro" className="lg:col-span-2">
          <Barras cor="entrada" vazio="Nenhuma entrada de venda neste mês."
            itens={canais.map((c) => ({ ...c, href: c.id ? `/lancamentos?mes=${mes}&canal=${c.id}` : undefined }))} />
          <p className="mt-4 text-xs text-nevoa/60">
            Mercado Livre entra como saque mensal da conta Mercado Pago; TikTok entra por PIX no Nubank.
          </p>
        </Cartao>
        <Cartao titulo="Contas a pagar" className="lg:col-span-3"
          acao={<Link href="/lancamentos?status=pendente" className="text-xs text-nevoa hover:text-creme">Ver todas →</Link>}>
          {pendentes.length
            ? <TabelaLancamentos itens={pendentes} compacta />
            : <p className="text-sm text-nevoa/70">Nada pendente.</p>}
        </Cartao>
      </div>

      <Cartao titulo="Últimos lançamentos do mês"
        acao={<Link href={`/lancamentos?mes=${mes}`} className="text-xs text-nevoa hover:text-creme">Ver os {doMes.qtd} →</Link>}>
        <TabelaLancamentos itens={ultimos} compacta />
      </Cartao>
    </div>
  );
}

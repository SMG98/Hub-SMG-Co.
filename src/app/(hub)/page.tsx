import { Suspense } from "react";
import { brl, mesAnterior, mesCurto, nomeMes, nomeMesTitulo } from "@/lib/formato";
import {
  entradasPorCanal, listarLancamentos, mesesComDados, resumoPorMes, saidasPorCategoria, totais,
} from "@/modules/financeiro/consultas";
import {
  IconeBalanca, IconeCanal, IconeCarteira, IconeEtiqueta, IconeLista, IconeMeses, IconeRelogio, IconeSaida, IconeTendencia,
} from "../_ui/icones";
import { Cartao, Carregando, Indicador, LinkSeta, SemLoja, Titulo, Variacao, ordem } from "./_ui/basicos";
import { Barras } from "./_ui/barras";
import { Contador } from "./_ui/contador";
import { contexto } from "./_ui/contexto";
import { GraficoMensal } from "./_ui/grafico-mensal";
import { escolherMes } from "./_ui/mes";
import { Minigrafico } from "./_ui/minigrafico";
import { SeletorMes } from "./_ui/seletor-mes";
import { TabelaLancamentos } from "./_ui/tabela-lancamentos";

export default function Inicio(props: PageProps<"/">) {
  return (
    <div className="mx-auto max-w-[1280px]">
      <Suspense fallback={
        <div className="space-y-6">
          <Carregando altura="h-36" />
          <div className="grid gap-5 lg:grid-cols-4"><Carregando altura="h-80" className="lg:col-span-2" /><Carregando altura="h-80" className="lg:col-span-2" /></div>
          <Carregando />
        </div>}>
        <Painel searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

/** "Bom dia", "Boa tarde" ou "Boa noite" pelo horário de São Paulo. */
function saudacao() {
  const h = Number(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo", hour: "numeric", hour12: false })) % 24;
  return h < 5 ? "Boa noite," : h < 12 ? "Bom dia," : h < 18 ? "Boa tarde," : "Boa noite,";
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
  const idxMes = porMes.findIndex((p) => p.mes === mes);

  return (
    <div>
      <Titulo titulo={saudacao()} destaque={usuario.nome.split(" ")[0]}
        sobretitulo={<>{loja.nome} · Painel financeiro</>}
        sub={<>Este é o retrato de <b className="font-medium text-creme">{nomeMes(mes)}</b>: quanto entrou, quanto saiu e o que ainda falta pagar.</>}>
        <SeletorMes meses={meses} atual={mes} base="/" />
      </Titulo>

      {/* key={mes}: ao trocar de mês, tudo entra de novo com animação */}
      <div key={mes} className="space-y-6">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {/* Destaque: faturamento do mês */}
          <section className="cartao cartao-elevavel entra relative flex flex-col overflow-hidden p-7 sm:col-span-2 lg:row-span-2" style={ordem(1)}>
            <div className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-champanhe/10 blur-3xl" />
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.25em] text-champanhe">
                <IconeTendencia tamanho={15} /> Faturamento · {mesCurto(mes)}
              </p>
              <span className="text-xs"><Variacao atual={doMes.faturamento} anterior={doAnterior.faturamento} rotulo={rotAnt} /></span>
            </div>
            <p className="mt-6 font-display text-6xl leading-none tracking-tight sm:text-7xl">
              <Contador valor={doMes.faturamento} duracao={1800} atraso={300} />
            </p>
            <p className="mt-3 text-sm text-nevoa/60">
              {doMes.faturamento > 0
                ? <>Margem de <b className={`font-medium ${doMes.resultado < 0 ? "text-negativo" : "text-creme"}`}>
                    {((doMes.resultado / doMes.faturamento) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</b> sobre o que foi vendido no mês.</>
                : "Sem faturamento lançado no mês."}
            </p>
            <div className="mt-auto pt-8">
              <Minigrafico id="fat" valores={porMes.map((p) => p.faturamento)} destaque={idxMes} />
              <div className="mt-2 flex justify-between text-[10px] uppercase tracking-wider text-nevoa/40">
                <span>{mesCurto(porMes[0].mes)}</span>
                <span>{mesCurto(porMes.at(-1)!.mes)}</span>
              </div>
            </div>
          </section>

          <Indicador i={2} rotulo="Saídas pagas" valor={doMes.saidasPagas} icone={<IconeSaida tamanho={16} />}
            detalhe={<Variacao atual={doMes.saidasPagas} anterior={doAnterior.saidasPagas} rotulo={rotAnt} />} />
          <Indicador i={3} rotulo="Resultado" valor={doMes.resultado} negativo={doMes.resultado < 0} icone={<IconeBalanca tamanho={16} />}
            detalhe={doMes.faturamento > 0
              ? <>margem de {((doMes.resultado / doMes.faturamento) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</>
              : "sem faturamento lançado no mês"} />
          <Indicador i={4} rotulo="A pagar" valor={geral.aPagar} icone={<IconeRelogio tamanho={16} />}
            detalhe={<span className="inline-flex items-center gap-1.5">
              {pendentes.length > 0 && <i className="pulso size-1.5 rounded-full bg-alerta" />}
              {pendentes.length} conta{pendentes.length === 1 ? "" : "s"} pendente{pendentes.length === 1 ? "" : "s"}, todos os meses
            </span>} />
          <Indicador i={5} rotulo="Lançamentos" valor={doMes.qtd} formato="inteiro" icone={<IconeLista tamanho={16} />}
            detalhe={<LinkSeta href={`/lancamentos?mes=${mes}`}>ver os do mês</LinkSeta>} />
        </div>

        {doMes.naoFaturamento > 0 && (
          <p className="entra flex items-start gap-2 rounded-xl border border-champanhe/15 bg-champanhe/[0.04] px-4 py-3 text-xs text-nevoa/80" style={ordem(6)}>
            <span className="text-champanhe">◆</span>
            <span>Neste mês entraram também {brl(doMes.naoFaturamento)} que não são venda (ex.: resgate de aplicação).
            Eles contam no caixa, mas ficam fora do faturamento e do resultado.</span>
          </p>
        )}

        <div className="grid items-start gap-6 lg:grid-cols-5">
          <Cartao i={6} titulo="Faturamento × saídas" sub="Todos os meses com dados" icone={<IconeMeses tamanho={16} />} className="lg:col-span-3"
            acao={<LinkSeta href="/meses">Mês a mês</LinkSeta>}>
            <GraficoMensal mesDestaque={mes} dados={porMes.map((p) => ({
              mes: p.mes, rotulo: mesCurto(p.mes), faturamento: p.faturamento, saidas: p.saidasPagas, resultado: p.resultado,
            }))} />
            <div className="mt-5 grid grid-cols-3 gap-4 border-t border-white/[0.06] pt-5 text-xs">
              <div><p className="uppercase tracking-[0.15em] text-nevoa/45">Faturamento</p><p className="mt-1 text-sm font-medium tabular-nums">{brl(geral.faturamento)}</p></div>
              <div><p className="uppercase tracking-[0.15em] text-nevoa/45">Saídas</p><p className="mt-1 text-sm font-medium tabular-nums">{brl(geral.saidasPagas)}</p></div>
              <div><p className="uppercase tracking-[0.15em] text-nevoa/45">Resultado</p><p className={`mt-1 text-sm font-medium tabular-nums ${geral.resultado < 0 ? "text-negativo" : ""}`}>{brl(geral.resultado)}</p></div>
            </div>
            <p className="mt-3 text-[11px] text-nevoa/40">Acumulado desde {nomeMes(porMes[0].mes)}.</p>
          </Cartao>
          <Cartao i={7} titulo="Para onde foi o dinheiro" sub={`Saídas pagas em ${mesCurto(mes)}`} icone={<IconeEtiqueta tamanho={16} />} className="lg:col-span-2">
            <Barras vazio="Nenhuma saída paga neste mês."
              itens={categorias.map((c) => ({ ...c, href: c.id ? `/lancamentos?mes=${mes}&categoria=${c.id}` : undefined }))} />
          </Cartao>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-5">
          <Cartao i={8} titulo="De onde veio o dinheiro" sub={`Vendas em ${mesCurto(mes)}`} icone={<IconeCanal tamanho={16} />} className="lg:col-span-2">
            <Barras cor="entrada" vazio="Nenhuma entrada de venda neste mês."
              itens={canais.map((c) => ({ ...c, href: c.id ? `/lancamentos?mes=${mes}&canal=${c.id}` : undefined }))} />
            <p className="mt-4 border-t border-white/[0.06] pt-4 text-xs text-nevoa/50">
              Mercado Livre entra como saque mensal da conta Mercado Pago; TikTok entra por PIX no Nubank.
            </p>
          </Cartao>
          <Cartao i={9} titulo="Contas a pagar" sub="Pendentes em todos os meses" icone={<IconeCarteira tamanho={16} />} className="lg:col-span-3"
            acao={<LinkSeta href="/lancamentos?status=pendente">Ver todas</LinkSeta>}>
            {pendentes.length
              ? <TabelaLancamentos itens={pendentes} compacta />
              : <p className="text-sm text-nevoa/60">Nada pendente.</p>}
          </Cartao>
        </div>

        <Cartao i={10} titulo="Últimos lançamentos do mês" sub={nomeMesTitulo(mes)} icone={<IconeLista tamanho={16} />}
          acao={<LinkSeta href={`/lancamentos?mes=${mes}`}>Ver os {doMes.qtd}</LinkSeta>}>
          <TabelaLancamentos itens={ultimos} compacta />
        </Cartao>
      </div>
    </div>
  );
}

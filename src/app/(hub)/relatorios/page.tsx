import Link from "next/link";
import { Suspense, type CSSProperties, type ReactNode } from "react";
import { brl, brlCompacto, dataBR, mesCurto, nomeMes, nomeMesTitulo } from "@/lib/formato";
import { mesDeHoje } from "@/modules/financeiro/recorrencias";
import { anoEmMeses, mesesDoRelatorio, relatorioDoMes, type RelatorioMes } from "@/modules/financeiro/relatorios";
import {
  IconeAperto, IconeBalanca, IconeCanal, IconeCarteira, IconeEtiqueta, IconeFornecedores, IconeLista, IconeMeses,
  IconeRelogio, IconeRepetir, IconeSaida, IconeTendencia,
} from "../../_ui/icones";
import { Cartao, Carregando, Indicador, LinkSeta, SemLoja, Titulo, Variacao, ordem } from "../_ui/basicos";
import { Contador } from "../_ui/contador";
import { contexto } from "../_ui/contexto";
import { escolherMes } from "../_ui/mes";
import { SeletorMes } from "../_ui/seletor-mes";
import { BotaoImprimir } from "./botao-imprimir";
import { GraficoFluxo } from "./grafico-fluxo";
import { JanelaResultado } from "./janela-resultado";

export const metadata = { title: "Relatórios · HUB SMG & Co." };

export default function Relatorios(props: PageProps<"/relatorios">) {
  return (
    <div className="mx-auto max-w-[1280px]">
      <Suspense fallback={<div className="space-y-6"><Carregando altura="h-40" /><Carregando altura="h-28" /><Carregando /><Carregando altura="h-96" /></div>}>
        <Conteudo searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

const pct = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
const neg = (v: number) => (v < 0 ? "text-negativo" : "");
const margem = (r: number, f: number) => (f ? pct((r / f) * 100) : "—");
const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

async function Conteudo({ searchParams }: Pick<PageProps<"/relatorios">, "searchParams">) {
  const { loja } = await contexto();
  if (!loja) return <SemLoja />;
  const meses = await mesesDoRelatorio(loja.id);
  if (!meses.length) return <SemLoja />;
  const mes = escolherMes((await searchParams).mes, meses);
  const ano = mes.slice(0, 4);
  const anos = [...new Set(meses.map((m) => m.slice(0, 4)))].sort();
  const [r, quadros] = await Promise.all([relatorioDoMes(loja.id, mes), anoEmMeses(loja.id, ano)]);
  const hoje = mesDeHoje();
  const emAndamento = mes === hoje;
  const rotAnt = mesCurto(r.anterior);

  return (
    <div>
      <Titulo sobretitulo={<>{loja.nome} · Relatórios</>} titulo="Relatório de" destaque={nomeMesTitulo(mes).replace(" de ", " ")}
        sub={emAndamento
          ? "Mês em andamento: os números mudam conforme entram novos lançamentos."
          : "O fechamento completo do mês: quanto entrou, quanto saiu, para onde foi e como se compara com os outros meses."}>
        <div className="nao-imprimir flex flex-wrap items-center gap-3">
          <SeletorMes meses={meses} atual={mes} base="/relatorios" />
          <BotaoImprimir />
        </div>
      </Titulo>

      <div key={mes} className="space-y-6">
        {/* O ano em 12 quadros */}
        <section className="cartao entra p-5" style={ordem(1)}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-nevoa/80">
              <IconeMeses tamanho={15} className="text-champanhe" /> O ano de {ano}, mês a mês
            </p>
            {anos.length > 1 && (
              <div className="nao-imprimir flex gap-1 text-xs">
                {anos.map((a) => (
                  <Link key={a} href={`/relatorios?mes=${meses.find((m) => m.startsWith(a))}`}
                    className={`rounded-full px-3 py-1 ring-1 transition ${a === ano ? "bg-champanhe/15 text-champanhe-claro ring-champanhe/40" : "text-nevoa/60 ring-white/10 hover:text-creme"}`}>{a}</Link>
                ))}
              </div>
            )}
          </div>
          <QuadrosDoAno quadros={quadros} atual={mes} hoje={hoje} />
          <p className="mt-3 text-[11px] text-nevoa/45">
            Barras: entrou e saiu da conta. <span className="text-champanhe">◆</span> = lucro real do mês fechado; sem o ◆, o número é o saldo do caixa.
          </p>
        </section>

        <Resumo r={r} emAndamento={emAndamento} />

        <ResultadoRealSecao r={r} />

        <div className="entra pt-4" style={ordem(3)}>
          <p className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.3em] text-champanhe">
            <span className="h-px w-6 bg-champanhe/60" />Caixa do mês
          </p>
          <p className="mt-2 max-w-3xl text-sm text-nevoa/60">
            Daqui para baixo é o dinheiro que passou pela conta no mês, pelos lançamentos. O Mercado Livre entra como saque
            do Mercado Pago (não como venda), e os fornecedores aparecem quando são pagos, por isso o caixa não bate com o resultado real das vendas.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <Indicador i={3} rotulo="Entrou na conta (vendas)" valor={r.doMes.faturamento} icone={<IconeTendencia tamanho={16} />}
            detalhe={<Comparacoes atual={r.doMes.faturamento} anterior={r.doAnterior.faturamento} media={r.media.faturamento} rotulo={rotAnt} temMedia={r.media.meses > 0} />} />
          <Indicador i={4} rotulo="Saídas pagas" valor={r.doMes.saidasPagas} icone={<IconeSaida tamanho={16} />}
            detalhe={<Comparacoes atual={r.doMes.saidasPagas} anterior={r.doAnterior.saidasPagas} media={r.media.saidasPagas} rotulo={rotAnt} temMedia={r.media.meses > 0} />} />
          <Indicador i={5} rotulo="Saldo do caixa" valor={r.doMes.resultado} negativo={r.doMes.resultado < 0} icone={<IconeBalanca tamanho={16} />}
            detalhe={<Comparacoes reais atual={r.doMes.resultado} anterior={r.doAnterior.resultado} media={r.media.resultado} rotulo={rotAnt} temMedia={r.media.meses > 0} temAnterior={r.temAnterior} />} />
          <Indicador i={6} rotulo="A pagar no mês" valor={r.doMes.aPagar} icone={<IconeRelogio tamanho={16} />}
            detalhe={r.pendentes.length
              ? `${r.pendentes.length} conta${r.pendentes.length === 1 ? "" : "s"} pendente${r.pendentes.length === 1 ? "" : "s"}`
              : "tudo pago"} />
        </div>

        <TabelaComparativa r={r} />

        <Cartao i={8} titulo="Fluxo de caixa do mês" sub="Quanto já tinha entrado e saído até cada dia · passe o mouse para ver o saldo" icone={<IconeCarteira tamanho={16} />}>
          <GraficoFluxo dias={r.fluxo} rotuloMes={nomeMes(mes)} />
          <p className="mt-4 text-xs text-nevoa/55">
            Entradas incluem tudo que entrou no caixa ({brl(r.doMes.entradas)}, {r.qtdEntradas} lançamento{r.qtdEntradas === 1 ? "" : "s"});
            saídas são só as pagas ({brl(r.doMes.saidasPagas)}). Saldo de caixa do mês:{" "}
            <b className={`font-medium ${neg(r.doMes.resultadoCaixa)}`}>{brl(r.doMes.resultadoCaixa)}</b>.
          </p>
        </Cartao>

        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Cartao i={9} titulo="Saídas por categoria" sub={`${mesCurto(mes)} comparado com ${rotAnt}`} icone={<IconeEtiqueta tamanho={16} />}>
            <TabelaComparar itens={r.categorias} rotAnt={rotAnt} cor="saida" vazio="Nenhuma saída paga neste mês."
              href={(id) => `/lancamentos?mes=${mes}&categoria=${id}`} />
          </Cartao>
          <Cartao i={10} titulo="Faturamento por canal" sub={`${mesCurto(mes)} comparado com ${rotAnt}`} icone={<IconeCanal tamanho={16} />}>
            <TabelaComparar itens={r.canais} rotAnt={rotAnt} cor="entrada" vazio="Nenhuma entrada de venda neste mês."
              href={(id) => `/lancamentos?mes=${mes}&canal=${id}`} />
            {r.doMes.naoFaturamento > 0 && (
              <p className="mt-4 border-t border-white/[0.06] pt-4 text-xs text-nevoa/55">
                Fora do faturamento: {brl(r.doMes.naoFaturamento)} que entraram mas não são venda (ex.: resgate de aplicação).
              </p>
            )}
          </Cartao>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Cartao i={11} titulo="Fornecedores do mês" sub="Para quem foi o dinheiro" icone={<IconeFornecedores tamanho={16} />}>
            <Fornecedores r={r} />
          </Cartao>
          <Cartao i={12} titulo="Despesas recorrentes" sub="Situação de cada uma neste mês" icone={<IconeRepetir tamanho={16} />}
            acao={<span className="nao-imprimir"><LinkSeta href="/lancamentos?aba=recorrentes">Ver todas</LinkSeta></span>}>
            <Recorrentes r={r} />
          </Cartao>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Cartao i={13} titulo="Maiores saídas" sub="Os 5 maiores pagamentos do mês" icone={<IconeSaida tamanho={16} />}>
            <Maiores itens={r.maioresSaidas} vazio="Nenhuma saída paga neste mês." />
          </Cartao>
          <Cartao i={14} titulo="Maiores entradas" sub="As 5 maiores entradas do mês" icone={<IconeTendencia tamanho={16} />}>
            <Maiores itens={r.maioresEntradas} vazio="Nenhuma entrada neste mês." />
          </Cartao>
        </div>

        {r.pendentes.length > 0 && (
          <Cartao i={15} titulo="Ainda a pagar deste mês" sub={`${r.pendentes.length} conta${r.pendentes.length === 1 ? "" : "s"} · ${brl(r.doMes.aPagar)}`}
            icone={<IconeRelogio tamanho={16} />}
            acao={<span className="nao-imprimir"><LinkSeta href={`/lancamentos?mes=${mes}&status=pendente`}>Abrir</LinkSeta></span>}>
            <Maiores itens={r.pendentes} vazio="" />
          </Cartao>
        )}

        <MercadoLivre r={r} />

        <Acumulado r={r} />

        <p className="nao-imprimir flex flex-wrap items-center gap-x-4 gap-y-2 pb-4 text-xs text-nevoa/50">
          <IconeLista tamanho={14} />
          <span>{r.doMes.qtd} lançamentos no mês.</span>
          <LinkSeta href={`/lancamentos?mes=${mes}`}>Ver todos os lançamentos de {mesCurto(mes)}</LinkSeta>
          <LinkSeta href={`/?mes=${mes}`}>Abrir o painel do mês</LinkSeta>
        </p>
      </div>
    </div>
  );
}

// ------------------------------------------------------------- Seções ---

type Quadro = Awaited<ReturnType<typeof anoEmMeses>>[number];

/** 12 quadros (jan a dez). Mês com dados abre o relatório; sem dados fica apagado. */
function QuadrosDoAno({ quadros, atual, hoje }: { quadros: Quadro[]; atual: string; hoje: string }) {
  const max = Math.max(1, ...quadros.map((q) => Math.max(q.faturamento, q.saidas)));
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-12">
      {quadros.map((q, n) => {
        const i = Number(q.mes.slice(5)) - 1;
        const ativo = q.mes === atual;
        const futuro = q.mes > hoje;
        const corpo = (
          <>
            <div className="flex items-baseline justify-between">
              <span className={`font-display text-xl capitalize ${ativo ? "text-champanhe-claro" : ""}`}>{MESES_CURTOS[i]}</span>
              {q.mes === hoje && <i className="pulso size-1.5 rounded-full bg-champanhe" title="Mês em andamento" />}
            </div>
            {q.temDados ? (
              <>
                <p className="mt-2 whitespace-nowrap text-[11px] tabular-nums text-creme/90">{brlCompacto(q.real?.vendas || q.faturamento || q.vendasMl)}</p>
                <div className="mt-2 flex h-8 items-end gap-1">
                  <span className="w-1/2 rounded-t-sm bg-gradient-to-t from-entrada/40 to-entrada barra-sobe"
                    style={{ height: `${Math.max(4, (q.faturamento / max) * 100)}%`, animationDelay: `${200 + n * 50}ms` }} />
                  <span className="w-1/2 rounded-t-sm bg-gradient-to-t from-saida/40 to-saida barra-sobe"
                    style={{ height: `${Math.max(4, (q.saidas / max) * 100)}%`, animationDelay: `${240 + n * 50}ms` }} />
                </div>
                {q.real ? (
                  <p className={`mt-2 whitespace-nowrap text-[10px] font-medium tabular-nums ${q.real.lucroReal < 0 ? "text-negativo" : "text-champanhe"}`}
                    title="Lucro real do mês fechado">
                    ◆ {q.real.lucroReal >= 0 ? "+" : ""}{brlCompacto(q.real.lucroReal).replace("R$ -", "−R$ ")}
                  </p>
                ) : (
                  <p className={`mt-2 whitespace-nowrap text-[10px] tabular-nums ${q.resultado < 0 ? "text-negativo" : "text-nevoa/60"}`}
                    title="Saldo do caixa (mês sem resultado real fechado)">
                    {q.resultado >= 0 ? "+" : ""}{brlCompacto(q.resultado).replace("R$ -", "−R$ ")}
                  </p>
                )}
              </>
            ) : (
              <p className="mt-3 text-[10px] uppercase tracking-wider text-nevoa/35">{futuro ? "ainda não chegou" : "sem dados"}</p>
            )}
          </>
        );
        const base = "entra-suave block rounded-xl border p-3 transition duration-300";
        const estilo = { "--i": n } as CSSProperties;
        return q.temDados ? (
          <Link key={q.mes} href={`/relatorios?mes=${q.mes}`} style={estilo} aria-current={ativo ? "page" : undefined}
            title={`${nomeMesTitulo(q.mes)}: faturamento ${brl(q.faturamento)}, saídas ${brl(q.saidas)}, resultado ${brl(q.resultado)}`}
            className={`${base} ${ativo
              ? "border-champanhe/50 bg-champanhe/[0.08] shadow-[0_0_30px_-8px_rgba(216,189,138,0.45)]"
              : "border-white/[0.06] bg-white/[0.02] hover:-translate-y-1 hover:border-champanhe/30 hover:bg-white/[0.04]"}`}>
            {corpo}
          </Link>
        ) : (
          <div key={q.mes} style={estilo} className={`${base} border-dashed border-white/[0.05] opacity-50`}>{corpo}</div>
        );
      })}
    </div>
  );
}

/** Diferença em reais ("+R$ 1.200 vs. out/26"): para o resultado, que pode ser negativo, % confunde. */
function DiferencaReais({ atual, anterior, rotulo }: { atual: number; anterior: number; rotulo: string }) {
  const v = atual - anterior;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className={`rounded-full bg-white/[0.05] px-2 py-0.5 font-medium ring-1 ring-white/[0.06] ${v < 0 ? "text-negativo" : "text-creme/90"}`}>
        {v > 0 ? "▲ +" : v < 0 ? "▼ " : "= "}{brl(v)}
      </span>
      <span className="text-nevoa/50">vs. {rotulo}</span>
    </span>
  );
}

/** "▲ 12% vs. out/26" e "▲ 5% vs. média" (ou a diferença em reais, com `reais`). */
function Comparacoes({ atual, anterior, media, rotulo, temMedia, reais = false, temAnterior = true }: {
  atual: number; anterior: number; media: number; rotulo: string; temMedia: boolean; reais?: boolean; temAnterior?: boolean;
}) {
  if (reais) {
    return (
      <div className="space-y-1.5">
        <div>{temAnterior ? <DiferencaReais atual={atual} anterior={anterior} rotulo={rotulo} /> : <span className="text-nevoa/50">sem comparação com {rotulo}</span>}</div>
        {temMedia && <div><DiferencaReais atual={atual} anterior={media} rotulo="média" /></div>}
      </div>
    );
  }
  return (
    <div className="space-y-1.5">
      <div><Variacao atual={atual} anterior={anterior} rotulo={rotulo} /></div>
      {temMedia && <div><Variacao atual={atual} anterior={media} rotulo="média" /></div>}
    </div>
  );
}

/** Parágrafo que conta o mês em palavras. */
function Resumo({ r, emAndamento }: { r: RelatorioMes; emAndamento: boolean }) {
  const d = r.doMes;
  const frases: ReactNode[] = [];
  const b = (t: ReactNode, cls = "") => <b className={`font-medium text-creme ${cls}`}>{t}</b>;
  const varia = (a: number, b0: number) => {
    if (!b0) return "";
    const p = ((a - b0) / Math.abs(b0)) * 100;
    return Math.abs(p) < 0.5 ? `, praticamente igual a ${mesCurto(r.anterior)}` : `, ${Math.abs(p).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}% ${p > 0 ? "acima" : "abaixo"} de ${mesCurto(r.anterior)}`;
  };

  const real = r.real;
  if (real) {
    frases.push(<>{nomeMesTitulo(r.mes)} vendeu {b(brl(real.aprovadas))} (já sem cancelados e devoluções)
      {real.paresVendidos ? <> em {b(real.paresVendidos.toLocaleString("pt-BR"))} pares</> : null} e deu {b(brl(real.lucroReal), neg(real.lucroReal))} de lucro real
      {real.aprovadas ? <> ({margem(real.lucroReal, real.aprovadas)} das vendas)</> : null}.</>);
    if (r.realAnterior) {
      const dif = real.lucroReal - r.realAnterior.lucroReal;
      frases.push(<> Em {mesCurto(r.anterior)} o lucro real foi {brl(r.realAnterior.lucroReal)} ({dif >= 0 ? "+" : "−"}{brl(Math.abs(dif))} agora).</>);
    }
  }
  if (d.qtd === 0) {
    if (!real) frases.push(<>Não há lançamentos financeiros em {nomeMes(r.mes)}.</>);
  } else if (real) {
    frases.push(<> No caixa, entraram {b(brl(d.entradas))} na conta e foram pagos {b(brl(d.saidasPagas))}.</>);
    const [forn] = r.fornecedores;
    if (forn) frases.push(<> O principal fornecedor pago foi {b(forn.nome)}, com {brl(forn.total)}.</>);
    if (d.aPagar) frases.push(<> Ficaram {b(brl(d.aPagar))} a pagar nos lançamentos.</>);
  } else {
    frases.push(<>{nomeMesTitulo(r.mes)} {emAndamento ? "está, até agora, com" : "fechou com"} {b(brl(d.faturamento))} de vendas entrando na conta{varia(d.faturamento, r.doAnterior.faturamento)}.</>);
    frases.push(<> As saídas pagas somaram {b(brl(d.saidasPagas))} e o saldo do caixa {emAndamento ? "está em" : "foi de"} {b(brl(d.resultado), neg(d.resultado))}.
      {" "}O resultado real deste mês ainda não foi fechado.</>);
    const [top] = r.categorias;
    if (top?.atual) {
      frases.push(<> O maior gasto foi com {b(top.nome)}: {brl(top.atual)}, {pct((top.atual / d.saidasPagas) * 100)} das saídas.</>);
    }
    const subiu = r.categorias.filter((c) => r.temAnterior && c.atual - c.anterior > 0).toSorted((x, y) => (y.atual - y.anterior) - (x.atual - x.anterior))[0];
    if (subiu && subiu.nome !== top?.nome && subiu.atual - subiu.anterior > 0.05 * d.saidasPagas) {
      frases.push(<> O que mais cresceu em relação a {mesCurto(r.anterior)} foi {b(subiu.nome)} (+{brl(subiu.atual - subiu.anterior)}).</>);
    }
    const [forn] = r.fornecedores;
    if (forn) frases.push(<> O principal fornecedor foi {b(forn.nome)}, com {brl(forn.total)}.</>);
    if (r.recorrentes.length) {
      const pagas = r.recorrentes.filter((x) => x.situacao === "pago").length;
      const n = r.recorrentes.length;
      frases.push(pagas === n
        ? <> {n === 1 ? "A despesa recorrente foi paga" : `As ${n} despesas recorrentes foram pagas`}.</>
        : pagas === 0
          ? <> Nenhuma das {n} despesas recorrentes foi paga{emAndamento ? " ainda" : ""}.</>
          : <> {pagas} de {n} despesas recorrentes foram pagas.</>);
    }
    if (d.aPagar) frases.push(<> Ficaram {b(brl(d.aPagar))} a pagar.</>);
    if (d.naoFaturamento) frases.push(<> Entraram também {brl(d.naoFaturamento)} que não são venda e ficam fora do resultado.</>);
    if (r.ano.meses > 1 && r.ano.posicao) {
      frases.push(<> No ranking de faturamento de {r.ano.ano}, é o {b(`${r.ano.posicao}º`)} de {r.ano.meses} meses até aqui.</>);
    }
  }
  if (r.mercadoLivre) {
    frases.push(<> No Mercado Livre foram {b(r.mercadoLivre.pedidos.toLocaleString("pt-BR"))} pedidos, somando {b(brl(r.mercadoLivre.bruto))} em vendas.</>);
  }

  return (
    <section className="cartao entra relative overflow-hidden p-7" style={ordem(2)}>
      <div className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-champanhe/10 blur-3xl" />
      <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.25em] text-champanhe">Resumo do mês</p>
      <p className="max-w-4xl font-display text-xl leading-relaxed text-nevoa/90 sm:text-2xl">{frases}</p>
    </section>
  );
}

/** Este mês × mês anterior × média dos outros meses. */
function TabelaComparativa({ r }: { r: RelatorioMes }) {
  const th = "px-3 pb-3 text-right text-[10px] font-semibold uppercase tracking-[0.18em] text-nevoa/45";
  const td = "px-3 py-3 text-right tabular-nums";
  const a = r.doMes, b = r.doAnterior, m = r.media;
  const linhas: { rotulo: string; atual: number; anterior: number; media?: number; forte?: boolean; dica?: string }[] = [
    { rotulo: "Faturamento", atual: a.faturamento, anterior: b.faturamento, media: m.faturamento },
    { rotulo: "Outras entradas", atual: a.naoFaturamento, anterior: b.naoFaturamento, dica: "Entradas que não são venda, como resgate de aplicação" },
    { rotulo: "Saídas pagas", atual: a.saidasPagas, anterior: b.saidasPagas, media: m.saidasPagas },
    { rotulo: "A pagar", atual: a.aPagar, anterior: b.aPagar },
    { rotulo: "Resultado", atual: a.resultado, anterior: b.resultado, media: m.resultado, forte: true },
    { rotulo: "Saldo de caixa", atual: a.resultadoCaixa, anterior: b.resultadoCaixa, dica: "Tudo que entrou menos o que foi pago" },
  ];
  const dif = (x: number, y: number) => {
    const v = x - y;
    if (!y && !x) return <span className="text-nevoa/30">—</span>;
    return <span className={v < 0 ? "text-negativo" : "text-creme/80"}>{v > 0 ? "+" : ""}{brl(v)}</span>;
  };
  return (
    <Cartao i={7} titulo="Comparativo" sub={`${nomeMesTitulo(r.mes)} × ${nomeMes(r.anterior)} × média${r.media.meses ? ` dos outros ${r.media.meses} meses` : ""}`} icone={<IconeBalanca tamanho={16} />}>
      <div className="-mx-6 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-white/[0.06]">
            <tr>
              <th className={`${th} pl-6 text-left!`} />
              <th className={`${th} text-champanhe!`}>{mesCurto(r.mes)}</th>
              <th className={th}>{mesCurto(r.anterior)}</th>
              <th className={th}>Diferença</th>
              <th className={`${th} pr-6`}>Média</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.04]">
            {linhas.map((l, n) => (
              <tr key={l.rotulo} className={`linha entra-suave ${l.forte ? "bg-champanhe/[0.04] font-semibold" : ""}`} style={{ "--i": n } as CSSProperties}>
                <td className="px-3 py-3 pl-6" title={l.dica}>{l.rotulo}</td>
                <td className={`${td} font-medium ${neg(l.atual)}`}>{brl(l.atual)}</td>
                <td className={`${td} text-nevoa ${neg(l.anterior)}`}>{r.temAnterior ? brl(l.anterior) : "—"}</td>
                <td className={td}>{r.temAnterior ? dif(l.atual, l.anterior) : "—"}</td>
                <td className={`${td} pr-6 text-nevoa ${neg(l.media ?? 0)}`}>{l.media !== undefined && r.media.meses ? brl(l.media) : "—"}</td>
              </tr>
            ))}
            <tr className="linha">
              <td className="px-3 py-3 pl-6">Margem</td>
              <td className={`${td} font-medium ${neg(a.resultado)}`}>{margem(a.resultado, a.faturamento)}</td>
              <td className={`${td} text-nevoa`}>{r.temAnterior ? margem(b.resultado, b.faturamento) : "—"}</td>
              <td className={td}>
                {r.temAnterior && a.faturamento && b.faturamento
                  ? (() => {
                      const pp = (a.resultado / a.faturamento - b.resultado / b.faturamento) * 100;
                      return <span className={pp < 0 ? "text-negativo" : "text-creme/80"}>{pp > 0 ? "+" : ""}{pp.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} p.p.</span>;
                    })()
                  : "—"}
              </td>
              <td className={`${td} pr-6 text-nevoa`}>{r.media.meses ? margem(m.resultado, m.faturamento) : "—"}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </Cartao>
  );
}

type LinhaComparar = RelatorioMes["categorias"][number];

/** Ranking com barra, valor do mês, % do total e variação contra o mês anterior. */
function TabelaComparar({ itens, rotAnt, cor, vazio, href }: {
  itens: LinhaComparar[]; rotAnt: string; cor: "entrada" | "saida"; vazio: string; href: (id: string) => string;
}) {
  const doMes = itens.filter((i) => i.atual > 0);
  const sumiram = itens.filter((i) => !i.atual && i.anterior);
  if (!doMes.length) return <p className="text-sm text-nevoa/60">{vazio}</p>;
  const soma = doMes.reduce((s, i) => s + i.atual, 0);
  const max = Math.max(...doMes.map((i) => i.atual));
  const barra = cor === "entrada" ? "bg-gradient-to-r from-entrada/50 to-entrada" : "bg-gradient-to-r from-saida/50 to-saida";
  return (
    <div>
      <ul className="space-y-1">
        {doMes.map((i, n) => {
          const v = i.anterior ? ((i.atual - i.anterior) / i.anterior) * 100 : null;
          const conteudo = (
            <>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate transition-colors group-hover:text-champanhe-claro">{i.nome}</span>
                <span className="flex shrink-0 items-baseline gap-3 tabular-nums">
                  {brl(i.atual)}
                  <span className="w-9 text-right text-xs text-nevoa/50">{((i.atual / soma) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%</span>
                  <span className="w-14 text-right text-[11px] text-nevoa/60" title={`${rotAnt}: ${brl(i.anterior)}`}>
                    {v === null ? <span className="text-champanhe/80">novo</span> : `${v > 0 ? "▲" : v < 0 ? "▼" : "="} ${Math.abs(v).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%`}
                  </span>
                </span>
              </div>
              <div className="mt-2 h-1.5 rounded-full bg-white/[0.04]">
                <div className={`barra-estica h-1.5 rounded-full ${barra}`}
                  style={{ width: `${Math.max(1, (i.atual / max) * 100)}%`, animationDelay: `${250 + n * 70}ms` }} />
              </div>
            </>
          );
          return (
            <li key={i.nome} className="entra-suave" style={{ "--i": n } as CSSProperties}>
              {i.id
                ? <Link href={href(i.id)} className="group -mx-3 block rounded-xl px-3 py-2 transition-colors hover:bg-white/[0.03]">{conteudo}</Link>
                : <div className="group py-2">{conteudo}</div>}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[11px] text-nevoa/45">Setas comparam com {rotAnt}.</p>
      {sumiram.length > 0 && (
        <p className="mt-1 text-[11px] text-nevoa/45">
          Teve em {rotAnt} e não teve neste mês: {sumiram.map((s) => `${s.nome} (${brl(s.anterior)})`).join(", ")}.
        </p>
      )}
    </div>
  );
}

function Fornecedores({ r }: { r: RelatorioMes }) {
  if (!r.fornecedores.length) return <p className="text-sm text-nevoa/60">Nenhum pagamento com fornecedor neste mês.</p>;
  const max = r.fornecedores[0].total;
  return (
    <ul className="space-y-3">
      {r.fornecedores.slice(0, 8).map((f, n) => (
        <li key={f.nome} className="entra-suave" style={{ "--i": n } as CSSProperties}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-baseline gap-3">
              <span className="w-5 shrink-0 text-[10px] tabular-nums text-nevoa/35">{String(n + 1).padStart(2, "0")}</span>
              <span className="truncate">{f.nome}</span>
            </span>
            <span className="shrink-0 tabular-nums">{brl(f.total)}</span>
          </div>
          <div className="ml-8 mt-1.5 h-1 rounded-full bg-white/[0.04]">
            <div className="barra-estica h-1 rounded-full bg-gradient-to-r from-champanhe/40 to-champanhe" style={{ width: `${Math.max(1, (f.total / max) * 100)}%`, animationDelay: `${250 + n * 70}ms` }} />
          </div>
          <p className="ml-8 mt-1 text-[11px] text-nevoa/50">
            {f.qtd} pagamento{f.qtd === 1 ? "" : "s"}{f.refs.length ? ` · REF ${f.refs.slice(0, 6).join(", ")}${f.refs.length > 6 ? ` e mais ${f.refs.length - 6}` : ""}` : ""}
          </p>
        </li>
      ))}
      {r.fornecedores.length > 8 && <li className="text-xs text-nevoa/50">e mais {r.fornecedores.length - 8} fornecedores.</li>}
    </ul>
  );
}

const SITUACAO: Record<string, { rotulo: string; cls: string }> = {
  pago: { rotulo: "Pago", cls: "bg-entrada/15 text-[#8cc0f7] ring-entrada/30" },
  pendente: { rotulo: "A pagar", cls: "bg-alerta/10 text-alerta ring-alerta/30" },
  falta: { rotulo: "Não lançado", cls: "bg-negativo/10 text-negativo ring-negativo/30" },
  futuro: { rotulo: "Futuro", cls: "bg-white/[0.04] text-nevoa/60 ring-white/10" },
};

function Recorrentes({ r }: { r: RelatorioMes }) {
  if (!r.recorrentes.length) return <p className="text-sm text-nevoa/60">Nenhuma despesa recorrente valia neste mês.</p>;
  const total = r.recorrentes.reduce((s, x) => s + x.pago, 0);
  const previsto = r.recorrentes.reduce((s, x) => s + x.previsto, 0);
  return (
    <div>
      <ul className="divide-y divide-white/[0.04]">
        {r.recorrentes.map((x, n) => {
          const s = SITUACAO[x.situacao];
          return (
            <li key={x.id} className="entra-suave flex items-center justify-between gap-3 py-2.5 text-sm" style={{ "--i": n } as CSSProperties}>
              <div className="min-w-0">
                <p className="truncate">{x.descricao}{x.parcela && x.parcelas ? <span className="text-nevoa/50"> · parcela {x.parcela}/{x.parcelas}</span> : null}</p>
                {x.categoria && <p className="text-[11px] text-nevoa/45">{x.categoria}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <span className="tabular-nums">{brl(x.pago || x.previsto)}</span>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ring-1 ${s.cls}`}>{s.rotulo}</span>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 border-t border-white/[0.06] pt-3 text-xs text-nevoa/55">
        Lançado: <b className="font-medium text-creme">{brl(total)}</b> · previsto: {brl(previsto)}
      </p>
    </div>
  );
}

function Maiores({ itens, vazio }: { itens: RelatorioMes["maioresSaidas"]; vazio: string }) {
  if (!itens.length) return <p className="text-sm text-nevoa/60">{vazio}</p>;
  return (
    <ul className="divide-y divide-white/[0.04]">
      {itens.map((l, n) => (
        <li key={l.id} className="entra-suave flex items-center justify-between gap-4 py-2.5 text-sm" style={{ "--i": n } as CSSProperties}>
          <div className="min-w-0">
            <p className="truncate">{l.descricao || l.fornecedor || l.categoria || l.canal || "Sem descrição"}</p>
            <p className="truncate text-[11px] text-nevoa/45">
              {dataBR(l.data)}{[l.categoria ?? l.canal, l.fornecedor, l.conta].filter(Boolean).map((t) => ` · ${t}`).join("")}
            </p>
          </div>
          <span className="shrink-0 font-medium tabular-nums">{brl(l.valor)}</span>
        </li>
      ))}
    </ul>
  );
}

function MercadoLivre({ r }: { r: RelatorioMes }) {
  const v = r.mercadoLivre;
  if (!v) {
    return (
      <section className="cartao entra flex flex-wrap items-center gap-4 p-5 text-sm text-nevoa/70" style={ordem(16)}>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.04] text-champanhe ring-1 ring-white/[0.06]"><IconeAperto tamanho={16} /></span>
        <p className="flex-1">Sem vendas do Mercado Livre registradas neste mês. Assim que a conta for conectada, os pedidos (até 12 meses para trás) aparecem aqui sozinhos.</p>
        <span className="nao-imprimir"><LinkSeta href="/mercado-livre">Mercado Livre</LinkSeta></span>
      </section>
    );
  }
  const rot = mesCurto(r.anterior);
  const caixas: { rotulo: string; valor: string; ant?: number; atual?: number }[] = [
    { rotulo: "Vendas (bruto)", valor: brl(v.bruto), atual: v.bruto, ant: v.anterior.bruto },
    { rotulo: "Pedidos", valor: v.pedidos.toLocaleString("pt-BR"), atual: v.pedidos, ant: v.anterior.pedidos },
    { rotulo: "Ticket médio", valor: brl(v.ticket), atual: v.ticket, ant: v.anterior.ticket },
    { rotulo: "Tarifas ML", valor: brl(v.tarifas) },
    { rotulo: "Frete pago", valor: brl(v.frete) },
    { rotulo: "Líquido estimado", valor: brl(v.liquido), atual: v.liquido, ant: v.anterior.liquido },
  ];
  return (
    <Cartao i={16} titulo="Mercado Livre no mês" sub="Vendas lidas da conta do Mercado Livre (não somam no faturamento acima, que vem dos saques)"
      icone={<IconeAperto tamanho={16} />} acao={<span className="nao-imprimir"><LinkSeta href="/mercado-livre">Abrir</LinkSeta></span>}>
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {caixas.map((c) => (
          <div key={c.rotulo} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
            <p className="text-[10px] uppercase tracking-[0.15em] text-nevoa/50">{c.rotulo}</p>
            <p className="mt-1.5 font-medium tabular-nums">{c.valor}</p>
            {c.ant !== undefined && c.atual !== undefined && <div className="mt-1.5 text-[11px]"><Variacao atual={c.atual} anterior={c.ant} rotulo={rot} /></div>}
          </div>
        ))}
      </div>
      {v.semFrete > 0 && <p className="mt-3 text-xs text-alerta/80">Frete ainda sendo calculado em {v.semFrete} pedido{v.semFrete === 1 ? "" : "s"}; o líquido pode baixar um pouco.</p>}
      {v.cancelados > 0 && <p className="mt-2 text-xs text-nevoa/55">{v.cancelados} pedido{v.cancelados === 1 ? "" : "s"} cancelado{v.cancelados === 1 ? "" : "s"} ({brl(v.valorCancelado)}), fora das contas.</p>}
      {v.maisVendidos.length > 0 && (
        <div className="mt-5 border-t border-white/[0.06] pt-4">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-nevoa/60">Mais vendidos</p>
          <ul className="divide-y divide-white/[0.04] text-sm">
            {v.maisVendidos.map((p) => (
              <li key={p.nome} className="flex justify-between gap-4 py-2">
                <span className="truncate">{p.nome}</span>
                <span className="shrink-0 tabular-nums text-nevoa">{p.qtd} un · <span className="text-creme">{brl(p.total)}</span></span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Cartao>
  );
}

function Acumulado({ r }: { r: RelatorioMes }) {
  const a = r.ano;
  if (!a.meses) return null;
  const caixa = (rotulo: string, valor: ReactNode, detalhe?: ReactNode) => (
    <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
      <p className="text-[10px] uppercase tracking-[0.15em] text-nevoa/50">{rotulo}</p>
      <p className="mt-2 text-lg font-medium tabular-nums">{valor}</p>
      {detalhe && <p className="mt-1 text-[11px] text-nevoa/50">{detalhe}</p>}
    </div>
  );
  return (
    <Cartao i={17} titulo={`Acumulado de ${a.ano} até ${mesCurto(r.mes)}`}
      sub={`${a.meses} ${a.meses === 1 ? "mês" : "meses"} com lançamentos`} icone={<IconeMeses tamanho={16} />}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {caixa("Faturamento", brl(a.faturamento))}
        {caixa("Saídas pagas", brl(a.saidasPagas))}
        {caixa("Resultado", <span className={neg(a.resultado)}>{brl(a.resultado)}</span>, a.faturamento ? `margem de ${margem(a.resultado, a.faturamento)}` : undefined)}
        {a.melhor && caixa("Melhor mês", nomeMesTitulo(a.melhor.mes).replace(/ de \d+$/, ""), `resultado de ${brl(a.melhor.resultado)}`)}
        {a.pior && a.meses > 1 && caixa("Mês mais fraco", nomeMesTitulo(a.pior.mes).replace(/ de \d+$/, ""), <span className={neg(a.pior.resultado)}>resultado de {brl(a.pior.resultado)}</span>)}
      </div>
    </Cartao>
  );
}

/** Das vendas ao lucro real (competência), como no Resumo Financeiro do Mercado Turbo. */
function ResultadoRealSecao({ r }: { r: RelatorioMes }) {
  const x = r.real;
  const valores = x ? {
    faturamentoBruto: x.faturamentoBruto, cancelado: x.cancelado, custoProdutos: x.custoProdutos, tarifa: x.tarifa,
    frete: x.frete, imposto: x.imposto, ads: x.ads, despesasOperacao: x.despesasOperacao, custosFixos: x.custosFixos,
    proLabore: x.proLabore, paresVendidos: x.paresVendidos, fonte: x.fonte, obs: x.obs,
    saldoConta: x.caixa?.saldoConta ?? null, aReceber: x.caixa?.aReceber ?? null, aPagarFornecedores: x.caixa?.aPagarFornecedores ?? null,
  } : null;

  if (!x) {
    return (
      <section className="cartao entra flex flex-wrap items-center gap-4 p-6" style={ordem(3)}>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-champanhe/10 text-champanhe ring-1 ring-champanhe/25"><IconeBalanca tamanho={17} /></span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-2xl">Resultado real ainda não fechado</p>
          <p className="mt-1 text-sm text-nevoa/60">
            Digite os números do Resumo Financeiro do Mercado Turbo (faturamento, custo, tarifa, frete) e o que foi pago de Ads e imposto
            para ver o lucro real de {nomeMes(r.mes)}. Abaixo está só o caixa.
          </p>
        </div>
        <JanelaResultado mes={r.mes} valores={null} rotuloBotao="Fechar resultado do mês" />
      </section>
    );
  }

  const base = x.aprovadas || 1;
  type LinhaConta = { rotulo: string; valor: number; tipo: "inicio" | "menos" | "sub" | "total" };
  const todas: LinhaConta[] = [
    { rotulo: "Faturamento bruto", valor: x.faturamentoBruto, tipo: "inicio" },
    { rotulo: "Cancelado e devolvido", valor: x.cancelado, tipo: "menos" },
    { rotulo: "Vendas aprovadas", valor: x.aprovadas, tipo: "sub" },
    { rotulo: "Custo dos pares vendidos", valor: x.custoProdutos, tipo: "menos" },
    { rotulo: "Tarifa do Mercado Livre", valor: x.tarifa, tipo: "menos" },
    { rotulo: "Frete vendedor", valor: x.frete, tipo: "menos" },
    { rotulo: "Imposto", valor: x.imposto, tipo: "menos" },
    { rotulo: "Lucro bruto", valor: x.lucroBruto, tipo: "total" },
    { rotulo: "Mercado Ads", valor: x.ads, tipo: "menos" },
    { rotulo: "Despesas da operação", valor: x.despesasOperacao, tipo: "menos" },
    { rotulo: "Custos fixos", valor: x.custosFixos, tipo: "menos" },
    { rotulo: "Lucro líquido", valor: x.lucroLiquido, tipo: "total" },
    { rotulo: "Pró-labore (retirada)", valor: x.proLabore, tipo: "menos" },
    { rotulo: "Lucro real", valor: x.lucroReal, tipo: "total" },
  ];
  const linhas = todas.filter((l) => l.tipo !== "menos" || l.valor);
  const max = Math.max(1, x.faturamentoBruto);
  const porPar = (v: number) => (x.paresVendidos ? brl(v / x.paresVendidos) : null);
  const ant = r.realAnterior;

  return (
    <Cartao i={3} titulo="Resultado real do mês" icone={<IconeBalanca tamanho={16} />}
      sub={<>Das vendas ao lucro{x.fonte ? <> · {x.fonte}</> : null}</>}
      acao={<JanelaResultado mes={r.mes} valores={valores} rotuloBotao="Corrigir números" />}>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {([
          ["Vendas aprovadas", x.aprovadas, ant?.aprovadas, x.paresVendidos ? `${x.paresVendidos.toLocaleString("pt-BR")} pares` : undefined],
          ["Lucro bruto", x.lucroBruto, ant?.lucroBruto, `${margem(x.lucroBruto, base)} · ${porPar(x.lucroBruto) ?? ""}${x.paresVendidos ? " por par" : ""}`],
          ["Lucro líquido", x.lucroLiquido, ant?.lucroLiquido, `${margem(x.lucroLiquido, base)} · ${porPar(x.lucroLiquido) ?? ""}${x.paresVendidos ? " por par" : ""}`],
          ["Lucro real", x.lucroReal, ant?.lucroReal, `${margem(x.lucroReal, base)} · ${porPar(x.lucroReal) ?? ""}${x.paresVendidos ? " por par" : ""}`],
        ] as const).map(([rot, v, vAnt, det], n) => (
          <div key={rot} className={`rounded-xl border p-4 ${rot === "Lucro real" ? "border-champanhe/40 bg-champanhe/[0.07]" : "border-white/[0.06] bg-white/[0.02]"}`}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-nevoa/55">{rot}</p>
            <p className={`mt-2 text-2xl font-semibold tabular-nums ${v < 0 ? "text-negativo" : rot === "Lucro real" ? "text-champanhe-claro" : ""}`}>
              <Contador valor={v} atraso={250 + n * 80} />
            </p>
            {det && <p className="mt-1.5 text-[11px] text-nevoa/55">{det.replace(/ · $/, "")}</p>}
            {vAnt !== undefined && <div className="mt-1.5 text-[11px]"><DiferencaReais atual={v} anterior={vAnt} rotulo={mesCurto(r.anterior)} /></div>}
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <ul className="lg:col-span-3">
          {linhas.map((l, n) => (
            <li key={l.rotulo} className={`entra-suave grid grid-cols-[1fr_auto] items-center gap-x-4 py-1.5 text-sm ${l.tipo === "total" ? "mt-1 border-t border-white/[0.08] pt-2.5 font-semibold" : ""}`}
              style={{ "--i": n } as CSSProperties}>
              <span className={l.tipo === "menos" ? "pl-4 text-nevoa/75" : l.rotulo === "Lucro real" ? "text-champanhe-claro" : ""}>
                {l.tipo === "menos" ? "− " : ""}{l.rotulo}
              </span>
              <span className={`tabular-nums ${l.tipo === "menos" ? "text-nevoa/75" : ""} ${l.valor < 0 ? "text-negativo" : ""}`}>
                {brl(l.valor)}
                <span className="ml-2 inline-block w-12 text-right text-[11px] font-normal text-nevoa/45">
                  {l.tipo === "inicio" ? "" : pct((l.valor / base) * 100)}
                </span>
              </span>
              <span className="col-span-2 mt-1 h-1 rounded-full bg-white/[0.03]">
                <span className={`barra-estica block h-1 rounded-full ${l.tipo === "menos" ? "bg-saida/70" : l.tipo === "total" ? "bg-champanhe" : "bg-entrada/80"}`}
                  style={{ width: `${Math.max(0.5, (Math.abs(l.valor) / max) * 100)}%`, animationDelay: `${200 + n * 50}ms` }} />
              </span>
            </li>
          ))}
          <li className="mt-3 text-[11px] text-nevoa/45">% sobre as vendas aprovadas.</li>
        </ul>

        <div className="space-y-4 lg:col-span-2">
          {x.caixa && (
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 text-sm">
              <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-nevoa/55">Posição de caixa no fechamento</p>
              <p className="flex justify-between py-1"><span className="text-nevoa/75">Na conta</span><span className="tabular-nums">{brl(x.caixa.saldoConta)}</span></p>
              <p className="flex justify-between py-1"><span className="text-nevoa/75">A receber do Mercado Livre</span><span className="tabular-nums">{brl(x.caixa.aReceber)}</span></p>
              <p className="flex justify-between py-1"><span className="text-nevoa/75">A pagar aos fornecedores</span><span className="tabular-nums text-negativo">−{brl(x.caixa.aPagarFornecedores)}</span></p>
              <p className="mt-2 flex justify-between border-t border-white/[0.08] pt-2 font-semibold">
                <span>Posição de caixa</span><span className={`tabular-nums ${neg(x.caixa.posicao)}`}>{brl(x.caixa.posicao)}</span>
              </p>
            </div>
          )}
          {x.obs && <p className="rounded-xl border border-champanhe/15 bg-champanhe/[0.04] p-4 text-xs leading-relaxed text-nevoa/75">{x.obs}</p>}
          <p className="text-[11px] text-nevoa/45">
            Este é o resultado das vendas do mês (competência). Ele não soma com o caixa abaixo: o caixa mostra quando o dinheiro entrou e saiu.
          </p>
        </div>
      </div>
    </Cartao>
  );
}

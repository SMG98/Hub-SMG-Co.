import { Suspense, type ReactNode } from "react";
import { brl, mesAnterior, mesCurto, nomeMes, nomeMesTitulo } from "@/lib/formato";
import { REDIRECT_URI, RETORNO_AUTOMATICO, aplicativo } from "@/modules/mercado-livre/conta";
import {
  hojeSP, maisVendidos, mesesComVendas, porDia, resumo, situacaoConta, ultimosPedidos,
} from "@/modules/mercado-livre/consultas";
import { IconeBalanca, IconeCaixa, IconeEtiqueta, IconeLista, IconeMeses, IconeRaio, IconeSeta, IconeTendencia } from "../../_ui/icones";
import { Cartao, Carregando, Indicador, SemLoja, Titulo, Variacao, ordem } from "../_ui/basicos";
import { Barras } from "../_ui/barras";
import { Contador } from "../_ui/contador";
import { contexto } from "../_ui/contexto";
import { escolherMes } from "../_ui/mes";
import { SeletorMes } from "../_ui/seletor-mes";
import { autorizar, desconectarConta, esquecerApp } from "./actions";
import { AoVivo } from "./_ui/ao-vivo";
import { Copiavel, FormularioApp, FormularioRetorno } from "./_ui/formularios";
import { GraficoDiario } from "./_ui/grafico-diario";
import { custosMes, situacaoCustos } from "@/modules/mercado-livre/custos";
import { resultadoReal } from "@/modules/financeiro/resultado-real";
import Link from "next/link";

export const metadata = { title: "Mercado Livre · HUB SMG & Co." };

export default function MercadoLivre(props: PageProps<"/mercado-livre">) {
  return (
    <div className="mx-auto max-w-[1280px]">
      <Suspense fallback={
        <div className="space-y-6">
          <Carregando altura="h-36" />
          <div className="grid gap-5 lg:grid-cols-4"><Carregando altura="h-72" className="lg:col-span-2" /><Carregando altura="h-72" className="lg:col-span-2" /></div>
        </div>}>
        <Conteudo searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ searchParams }: Pick<PageProps<"/mercado-livre">, "searchParams">) {
  const { loja } = await contexto();
  if (!loja) return <SemLoja />;
  const params = await searchParams;
  const erro = typeof params.erro === "string" ? params.erro : undefined;
  const [app, conta] = await Promise.all([aplicativo(), situacaoConta(loja.id)]);

  if (!app?.clientSecret) return <Configurar erro={erro} lojaNome={loja.nome} />;
  if (!conta) return <Autorizar erro={erro} lojaNome={loja.nome} />;
  return <Painel lojaId={loja.id} lojaNome={loja.nome} conta={conta} mesPedido={params.mes} />;
}

// ------------------------------------------------------------ Conectar ---

function Passo({ n, titulo, children, i, feito = false }: { n: number; titulo: string; children: ReactNode; i: number; feito?: boolean }) {
  return (
    <li className={`cartao entra relative flex gap-5 p-6 ${feito ? "opacity-55" : ""}`} style={ordem(i)}>
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-full font-display text-xl ring-1 ${
        feito ? "bg-emerald-400/10 text-emerald-300 ring-emerald-400/30" : "bg-gradient-to-br from-champanhe/25 to-champanhe/5 text-champanhe ring-champanhe/30"}`}>
        {feito ? "✓" : n}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="font-display text-2xl leading-tight">{titulo}</h2>
        <div className="mt-3 space-y-3 text-sm text-nevoa/80">{children}</div>
      </div>
    </li>
  );
}

function Cabecalho({ lojaNome }: { lojaNome: string }) {
  return (
    <Titulo sobretitulo={<>{lojaNome} · Mercado Livre</>} titulo="Vendas em" destaque="tempo real."
      sub="O HUB lê suas vendas direto do Mercado Livre, a mesma fonte que o Mercado Turbo usa. Conecte uma vez e os números se atualizam sozinhos." />
  );
}

const b = (t: ReactNode) => <b className="font-medium text-creme">{t}</b>;

function Configurar({ erro, lojaNome }: { erro?: string; lojaNome: string }) {
  return (
    <div>
      <Cabecalho lojaNome={lojaNome} />
      {erro && <p className="entra mb-6 rounded-xl border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{erro}</p>}
      <ol className="space-y-5">
        <Passo n={1} i={1} titulo="Crie o aplicativo do HUB no Mercado Livre">
          <p>
            Entre no <a href="https://developers.mercadolivre.com.br/devcenter" target="_blank" rel="noreferrer" className="link-sutil text-champanhe">DevCenter do Mercado Livre</a>{" "}
            com a conta da loja e clique em {b("Criar nova aplicação")}. Preencha assim:
          </p>
          <ul className="space-y-2 pl-1">
            <li>· Nome: {b("HUB SMG")} (nome curto e descrição podem ser qualquer coisa).</li>
            <li className="flex flex-wrap items-center gap-2">· URI de redirect: <Copiavel texto={REDIRECT_URI} /></li>
            <li>· Escopos: marque {b("todos")} (leitura, escrita e acesso offline).</li>
            <li>· Permissões: marque pelo menos {b("Vendas e envios")}. Tópicos e notificações: deixe em branco.</li>
            <li>· Se aparecer a opção {b("PKCE")}, deixe desligada.</li>
          </ul>
          <p>Salve. Na lista de aplicações aparecem o {b("App ID")} e a {b("Chave secreta")}.</p>
        </Passo>
        <Passo n={2} i={2} titulo="Copie o App ID e a Chave secreta para cá">
          <FormularioApp />
        </Passo>
        <Passo n={3} i={3} titulo="Autorize o HUB a ler suas vendas">
          <p>Aparece aqui depois do passo 2.</p>
        </Passo>
      </ol>
    </div>
  );
}

function Autorizar({ erro, lojaNome }: { erro?: string; lojaNome: string }) {
  return (
    <div>
      <Cabecalho lojaNome={lojaNome} />
      {erro && <p className="entra mb-6 rounded-xl border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{erro}</p>}
      <ol className="space-y-5">
        <Passo n={1} i={1} feito titulo="Aplicativo criado no Mercado Livre"><div>App ID e Chave secreta salvos.{" "}
          <form action={esquecerApp} className="inline"><button className="link-sutil text-xs text-nevoa/60">trocar</button></form></div>
        </Passo>
        <Passo n={2} i={2} titulo="Autorize o HUB">
          {!RETORNO_AUTOMATICO && (
            <div className="space-y-2 rounded-xl border border-champanhe/15 bg-champanhe/[0.04] px-4 py-3">
              <p>Antes, confira no <a href="https://developers.mercadolivre.com.br/devcenter" target="_blank" rel="noreferrer" className="link-sutil text-champanhe">DevCenter</a>{" "}
                que a {b("URI de redirect")} do aplicativo é exatamente esta (se não for, clique em editar, troque e salve):</p>
              <Copiavel texto={REDIRECT_URI} />
            </div>
          )}
          <p>Abre a tela do Mercado Livre. Confira que é a conta da loja {b(lojaNome)} e clique em {b("Permitir")}.</p>
          <form action={autorizar}>
            <button className="btn-primario h-12 px-6 text-sm">Autorizar no Mercado Livre <IconeSeta tamanho={16} className="seta" /></button>
          </form>
        </Passo>
        {!RETORNO_AUTOMATICO && (
          <Passo n={3} i={3} titulo="Cole o endereço da página que abriu">
            <p>
              Depois de permitir, abre uma página branca escrita {b("Example Domain")}. Ela é só um ponto de parada:
              clique na barra de endereço lá em cima, copie o endereço inteiro ({b("⌘C")}) e cole aqui ({b("⌘V")}).
              Ele termina com um código {b("code=TG-…")} que vale só alguns minutos.
            </p>
            <FormularioRetorno />
          </Passo>
        )}
      </ol>
    </div>
  );
}

// -------------------------------------------------------------- Painel ---

type Conta = NonNullable<Awaited<ReturnType<typeof situacaoConta>>>;

function progressoCarga(c: Conta) {
  if (c.cargaConcluida) return 1;
  if (!c.cargaCursor) return 0;
  const ini = c.buscarDesde.getTime();
  return Math.min(0.99, (c.cargaCursor.getTime() - ini) / (Date.now() - ini));
}

async function Painel({ lojaId, lojaNome, conta, mesPedido }: { lojaId: string; lojaNome: string; conta: Conta; mesPedido: unknown }) {
  const { hoje, ontem } = hojeSP();
  const mesHoje = hoje.slice(0, 7);
  const meses = await mesesComVendas(lojaId);
  if (!meses.includes(mesHoje)) meses.unshift(mesHoje);
  const mes = escolherMes(mesPedido, meses);
  const ant = mesAnterior(mes);

  const [rHoje, rOntem, rMes, rAnt, dias, top, ultimos, custos, custosAnt, sitCustos, fechamento] = await Promise.all([
    resumo(lojaId, hoje), resumo(lojaId, ontem), resumo(lojaId, mes), resumo(lojaId, ant),
    porDia(lojaId, mes), maisVendidos(lojaId, mes), ultimosPedidos(lojaId, 12),
    custosMes(lojaId, mes), custosMes(lojaId, ant), situacaoCustos(lojaId), resultadoReal(lojaId, mes),
  ]);
  // Sobra depois de tudo que o Mercado Livre cobra (antes do custo do produto).
  const sobra = rMes.liquido - custos.ads.custo - custos.outras;
  const sobraAnt = rAnt.liquido - custosAnt.ads.custo - custosAnt.outras;
  const rotAnt = mesCurto(ant);
  const pct = (v: number) => rMes.bruto ? `${((v / rMes.bruto) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "–";

  // Progresso da carga inicial (pela data do último pedido lido).
  const progresso = progressoCarga(conta);

  return (
    <div>
      <Titulo titulo="Mercado" destaque="Livre" sobretitulo={<>{lojaNome} · {conta.apelido ?? `conta ${conta.mlUserId}`}</>}
        sub={<>Vendas lidas direto do Mercado Livre. Os números se atualizam sozinhos enquanto esta tela está aberta.</>}>
        <div className="flex flex-col items-end gap-3">
          <AoVivo ultimaSync={conta.ultimaSync?.toISOString() ?? null} />
          <SeletorMes meses={meses} atual={mes} base="/mercado-livre" />
        </div>
      </Titulo>

      {!conta.cargaConcluida && (
        <div className="cartao entra mb-6 p-5" style={ordem(1)}>
          <div className="flex items-center justify-between text-sm">
            <p><span className="text-champanhe">◆</span> Trazendo seu histórico desde {nomeMes(conta.buscarDesde.toISOString().slice(0, 7))}…{" "}
              <b className="font-medium text-creme">{conta.pedidos.toLocaleString("pt-BR")} pedidos</b> até agora.</p>
            <span className="tabular-nums text-nevoa/60">{Math.round(progresso * 100)}%</span>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.05]">
            <div className="barra-brilho h-full rounded-full bg-gradient-to-r from-champanhe-escuro to-champanhe-claro transition-[width] duration-700"
              style={{ width: `${Math.max(3, progresso * 100)}%` }} />
          </div>
          <p className="mt-2 text-xs text-nevoa/45">Só na primeira vez. Deixe esta tela aberta até chegar em 100%.</p>
        </div>
      )}

      {(sitCustos?.adsErro || sitCustos?.faturamentoErro) && (
        <div className="entra mb-6 space-y-1 rounded-xl border border-alerta/25 bg-alerta/[0.06] px-4 py-3 text-sm text-alerta">
          {sitCustos.adsErro && <p>Ads: {sitCustos.adsErro}</p>}
          {sitCustos.faturamentoErro && <p>Fatura: {sitCustos.faturamentoErro}</p>}
          {/Reconectar/.test(`${sitCustos.adsErro}${sitCustos.faturamentoErro}`) && (
            <form action={desconectarConta} className="pt-2"><button className="btn-contorno h-9 px-4 text-xs">Reconectar</button></form>
          )}
        </div>
      )}

      {conta.ultimoErro && (
        <div className="entra mb-6 rounded-xl border border-negativo/25 bg-negativo/[0.07] px-4 py-3 text-sm text-negativo">
          Última tentativa falhou: {conta.ultimoErro}
          {/autoriza|Reconectar/i.test(conta.ultimoErro) && (
            <form action={desconectarConta} className="mt-2"><button className="btn-contorno h-9 px-4 text-xs">Reconectar</button></form>
          )}
        </div>
      )}

      <div key={mes} className="space-y-6">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {/* Destaque: hoje */}
          <section className="cartao cartao-elevavel entra relative flex flex-col overflow-hidden p-7 sm:col-span-2 lg:row-span-2" style={ordem(1)}>
            <div className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-entrada/10 blur-3xl" />
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.25em] text-champanhe">
                <IconeRaio tamanho={15} /> Vendido hoje
              </p>
              <span className="text-xs"><Variacao atual={rHoje.bruto} anterior={rOntem.bruto} rotulo="ontem" /></span>
            </div>
            <p className="mt-6 font-display text-6xl leading-none tracking-tight sm:text-7xl">
              <Contador valor={rHoje.bruto} duracao={1600} atraso={300} />
            </p>
            <div className="mt-6 grid grid-cols-3 gap-4 border-t border-white/[0.06] pt-5 text-xs">
              <div><p className="uppercase tracking-[0.15em] text-nevoa/45">Pedidos</p><p className="mt-1 text-lg font-medium tabular-nums">{rHoje.pedidos}</p></div>
              <div><p className="uppercase tracking-[0.15em] text-nevoa/45">Unidades</p><p className="mt-1 text-lg font-medium tabular-nums">{rHoje.unidades}</p></div>
              <div><p className="uppercase tracking-[0.15em] text-nevoa/45">Ticket médio</p><p className="mt-1 text-lg font-medium tabular-nums">{brl(rHoje.ticket)}</p></div>
            </div>
            <p className="mt-auto pt-6 text-xs text-nevoa/50">
              Ontem: {brl(rOntem.bruto)} em {rOntem.pedidos} pedido{rOntem.pedidos === 1 ? "" : "s"}.
              {rHoje.cancelados > 0 && <> Hoje {rHoje.cancelados} cancelado{rHoje.cancelados === 1 ? "" : "s"}.</>}
            </p>
          </section>

          <Indicador i={2} rotulo={`Vendido · ${mesCurto(mes)}`} valor={rMes.bruto} icone={<IconeTendencia tamanho={16} />}
            detalhe={<Variacao atual={rMes.bruto} anterior={rAnt.bruto} rotulo={rotAnt} />} />
          <Indicador i={3} rotulo="Sobra depois do ML" valor={sobra} negativo={sobra < 0} icone={<IconeBalanca tamanho={16} />}
            detalhe={rMes.semFrete > 0
              ? <>calculando o frete de {rMes.semFrete.toLocaleString("pt-BR")} pedidos…</>
              : <>{pct(sobra)} do vendido, depois de tarifas, frete, Ads e fatura · <Variacao atual={sobra} anterior={sobraAnt} rotulo={rotAnt} /></>} />
          <Indicador i={4} rotulo="Pedidos no mês" valor={rMes.pedidos} formato="inteiro" icone={<IconeLista tamanho={16} />}
            detalhe={<>{rMes.unidades.toLocaleString("pt-BR")} unidades · <Variacao atual={rMes.pedidos} anterior={rAnt.pedidos} rotulo={rotAnt} /></>} />
          <Indicador i={5} rotulo="Ticket médio" valor={rMes.ticket} icone={<IconeEtiqueta tamanho={16} />}
            detalhe={<>{rMes.cancelados} cancelado{rMes.cancelados === 1 ? "" : "s"} ({brl(rMes.valorCancelado)})</>} />
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-5">
          <Cartao i={6} titulo="Vendas por dia" sub={nomeMesTitulo(mes)} icone={<IconeMeses tamanho={16} />} className="lg:col-span-3">
            <GraficoDiario mes={mes} dias={dias} hoje={hoje} />
          </Cartao>
          <Cartao i={7} titulo="Para onde vai cada venda" sub={`Composição de ${mesCurto(mes)}`} icone={<IconeCaixa tamanho={16} />} className="lg:col-span-2">
            <Composicao bruto={rMes.bruto} tarifas={rMes.tarifas} frete={rMes.frete} ads={custos.ads.custo} outras={custos.outras} sobra={sobra} semFrete={rMes.semFrete} />
          </Cartao>
        </div>

        <Cartao i={8} titulo="Lucro do mês" sub={`Do vendido ao que sobra · ${nomeMesTitulo(mes)}`} icone={<IconeBalanca tamanho={16} />}
          acao={<StatusCustos sit={sitCustos} />}>
          <Lucro bruto={rMes.bruto} tarifas={rMes.tarifas} frete={rMes.frete} custos={custos} sobra={sobra}
            fechamento={fechamento} mes={mes} semFrete={rMes.semFrete} pendentes={sitCustos?.faturaPendentes ?? 0} />
        </Cartao>

        <div className="grid items-start gap-6 lg:grid-cols-5">
          <Cartao i={9} titulo="Mais vendidos" sub={`Por valor em ${mesCurto(mes)}`} icone={<IconeEtiqueta tamanho={16} />} className="lg:col-span-2">
            <Barras cor="entrada" vazio="Nenhuma venda neste mês." itens={top} />
          </Cartao>
          <Cartao i={10} titulo="Últimos pedidos" sub="Os mais recentes primeiro" icone={<IconeLista tamanho={16} />} className="lg:col-span-3">
            <Pedidos itens={ultimos} />
          </Cartao>
        </div>

        <div className="entra text-[11px] text-nevoa/40" style={ordem(11)}>
          Vendido = valor dos produtos nos pedidos não cancelados. Tarifa = comissão do Mercado Livre; frete = o que a loja pagou de envio.
          Os saques do Mercado Pago continuam em Lançamentos; estes números não entram no financeiro para não contar duas vezes.{" "}
          <form action={desconectarConta} className="inline"><button className="link-sutil">Desconectar o Mercado Livre</button></form>
        </div>
      </div>
    </div>
  );
}

function Composicao({ bruto, tarifas, frete, ads, outras, sobra, semFrete }: {
  bruto: number; tarifas: number; frete: number; ads: number; outras: number; sobra: number; semFrete: number;
}) {
  if (!bruto) return <p className="text-sm text-nevoa/60">Nenhuma venda neste mês.</p>;
  const partes = [
    { rotulo: "Fica com a loja", valor: sobra, cor: "bg-gradient-to-r from-champanhe-escuro to-champanhe-claro" },
    { rotulo: "Tarifas do ML", valor: tarifas, cor: "bg-saida" },
    { rotulo: "Frete", valor: frete, cor: "bg-saida/60" },
    { rotulo: "Publicidade (Ads)", valor: ads, cor: "bg-[#c2410c]" },
    ...(outras > 0 ? [{ rotulo: "Outras cobranças", valor: outras, cor: "bg-saida/30" }] : []),
  ];
  return (
    <div>
      <p className="font-display text-4xl tracking-tight"><Contador valor={bruto} atraso={400} /></p>
      <p className="mt-1 text-xs text-nevoa/50">vendido no mês</p>
      <div className="mt-6 flex h-3 overflow-hidden rounded-full bg-white/[0.04]">
        {partes.map((p) => p.valor > 0 && (
          <div key={p.rotulo} className={`${p.cor} barra-estica h-full first:rounded-l-full last:rounded-r-full`}
            style={{ width: `${(p.valor / bruto) * 100}%` }} title={`${p.rotulo}: ${brl(p.valor)}`} />
        ))}
      </div>
      <ul className="mt-5 space-y-3 text-sm">
        {partes.map((p) => (
          <li key={p.rotulo} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2.5"><i className={`size-2.5 rounded-sm ${p.cor}`} />{p.rotulo}</span>
            <span className="tabular-nums">{brl(p.valor)}
              <span className="ml-2 inline-block w-12 text-right text-xs text-nevoa/50">
                {((p.valor / bruto) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%
              </span>
            </span>
          </li>
        ))}
      </ul>
      {semFrete > 0 && (
        <p className="mt-4 flex items-center gap-2 text-[11px] text-alerta/90">
          <i className="pulso size-1.5 rounded-full bg-alerta" />
          Calculando o frete de {semFrete.toLocaleString("pt-BR")} pedido{semFrete === 1 ? "" : "s"}; a sobra ainda vai baixar um pouco.
        </p>
      )}
      <p className="mt-4 border-t border-white/[0.06] pt-3 text-[11px] text-nevoa/45">Antes do custo do produto; veja o lucro completo logo abaixo.</p>
    </div>
  );
}

type Custos = Awaited<ReturnType<typeof custosMes>>;
type SitCustos = Awaited<ReturnType<typeof situacaoCustos>>;

function StatusCustos({ sit }: { sit: SitCustos }) {
  if (!sit?.custosSync) return <span className="text-[11px] text-nevoa/45">lendo Ads e fatura…</span>;
  const hora = sit.custosSync.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
  return <span className="text-[11px] text-nevoa/45">Ads e fatura lidos às {hora} · a cada 10 min</span>;
}

function LinhaLucro({ rotulo, valor, bruto, detalhe, i, forte = false, menos = true }: {
    bruto: number; rotulo: ReactNode; valor: number; detalhe?: ReactNode; i: number; forte?: boolean; menos?: boolean;
  }) {
  const pct = (v: number) => `${((v / bruto) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
  return (
    <li className={`entra-suave flex items-baseline justify-between gap-4 py-3 ${forte ? "border-t border-champanhe/20" : ""}`} style={ordem(i)}>
      <div className="min-w-0">
        <p className={forte ? "font-display text-xl text-champanhe-claro" : "text-sm"}>{rotulo}</p>
        {detalhe && <p className="mt-0.5 text-xs text-nevoa/50">{detalhe}</p>}
      </div>
      <p className={`shrink-0 text-right tabular-nums ${forte ? `font-display text-2xl ${valor < 0 ? "text-negativo" : ""}` : "text-sm"}`}>
        {menos && !forte && valor > 0 ? "− " : ""}{brl(Math.abs(valor) < 0.005 ? 0 : forte ? valor : Math.abs(valor))}
        <span className="ml-2 inline-block w-12 text-xs text-nevoa/45">{pct(valor)}</span>
      </p>
    </li>
  );
}

/** A conta do mês, linha a linha, do vendido ao lucro. */
function Lucro({ bruto, tarifas, frete, custos, sobra, fechamento, mes, semFrete, pendentes }: {
  bruto: number; tarifas: number; frete: number; custos: Custos; sobra: number; pendentes: number;
  fechamento: Awaited<ReturnType<typeof resultadoReal>>; mes: string; semFrete: number;
}) {
  if (!bruto) return <p className="text-sm text-nevoa/60">Nenhuma venda neste mês.</p>;
  const outras = custos.fatura.filter((l) => l.classe === "outra");
  const roas = custos.ads.custo > 0 && custos.ads.receita > 0 ? custos.ads.receita / custos.ads.custo : null;
  const produto = fechamento?.custoProdutos ?? 0, imposto = fechamento?.imposto ?? 0;
  const lucro = sobra - produto - imposto;


  return (
    <div className="grid gap-8 lg:grid-cols-5">
      <ul className="divide-y divide-white/[0.04] lg:col-span-3">
        <LinhaLucro bruto={bruto} i={0} rotulo="Vendido" valor={bruto} menos={false} detalhe="Pedidos não cancelados" />
        <LinhaLucro bruto={bruto} i={1} rotulo="Tarifas de venda" valor={tarifas} detalhe="Comissão do Mercado Livre em cada pedido" />
        <LinhaLucro bruto={bruto} i={2} rotulo="Frete" valor={frete}
          detalhe={semFrete > 0 ? `Ainda calculando o frete de ${semFrete.toLocaleString("pt-BR")} pedidos` : "O que a loja pagou de envio"} />
        <LinhaLucro bruto={bruto} i={3} rotulo="Publicidade (Ads)" valor={custos.ads.custo}
          detalhe={custos.ads.fonte === "anuncios"
            ? <>Product Ads{roas ? <> · cada R$ 1 em Ads trouxe {brl(roas)} em vendas</> : null}</>
            : custos.ads.fonte === "fatura" ? "Da fatura do Mercado Livre (a API de Ads guarda só 90 dias)"
            : "Sem dados de Ads neste mês"} />
        <LinhaLucro bruto={bruto} i={4} rotulo="Outras cobranças do ML e Mercado Pago" valor={custos.outras}
          detalhe={outras.length ? `${outras.length} linha${outras.length === 1 ? "" : "s"} da fatura (detalhe ao lado)` : "Nada além do que já está acima"} />
        <LinhaLucro bruto={bruto} i={5} forte rotulo="Sobra depois do ML" valor={sobra} />
        {fechamento ? (
          <>
            <LinhaLucro bruto={bruto} i={6} rotulo="Custo dos produtos" valor={produto} detalhe="Do fechamento do mês em Relatórios" />
            <LinhaLucro bruto={bruto} i={7} rotulo="Impostos" valor={imposto} detalhe="Do fechamento do mês em Relatórios" />
            <LinhaLucro bruto={bruto} i={8} forte rotulo="Lucro" valor={lucro} />
          </>
        ) : (
          <li className="entra-suave py-3 text-xs text-nevoa/55" style={ordem(6)}>
            Falta o custo dos produtos e os impostos para chegar ao lucro.{" "}
            <Link href={`/relatorios?mes=${mes}`} className="link-sutil text-champanhe">Preencher o fechamento de {mesCurto(mes)} em Relatórios</Link>.
          </li>
        )}
      </ul>

      <div className="lg:col-span-2">
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-nevoa/45">
          Fatura do Mercado Livre{custos.faturaAberta && <span className="ml-2 rounded-full bg-alerta/10 px-2 py-0.5 text-alerta ring-1 ring-alerta/20">em aberto</span>}
        </p>
        {custos.fatura.length ? (
          <ul className="mt-3 space-y-2 text-sm">
            {custos.fatura.map((l) => (
              <li key={`${l.grupo}${l.tipo}${l.rotulo}`} className={`flex items-baseline justify-between gap-3 ${l.classe === "outra" ? "" : "text-nevoa/45"}`}>
                <span className="min-w-0">
                  <span className="truncate">{l.rotulo}</span>
                  <span className="ml-2 text-[10px] uppercase tracking-wider text-nevoa/40">
                    {l.grupo === "MP" ? "Mercado Pago" : "ML"}{l.classe !== "outra" && " · já contado"}
                  </span>
                </span>
                <span className="shrink-0 tabular-nums">{l.tipo === "bonus" ? "+ " : "− "}{brl(l.valor)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="mt-3 text-sm text-nevoa/55">Fatura deste mês ainda não lida.</p>}
        {pendentes > 0 && (
          <p className="mt-3 flex items-center gap-2 text-[11px] text-alerta/90">
            <i className="pulso size-1.5 rounded-full bg-alerta" />
            Lendo as faturas aos poucos (o Mercado Livre libera 5 consultas por minuto): faltam {pendentes}. Deixe a tela aberta.
          </p>
        )}
        <p className="mt-4 text-[11px] text-nevoa/40">
          Linhas “já contado” (tarifa de venda, frete e Ads) vêm dos pedidos e dos anúncios, por isso não são somadas de novo.
          {custos.periodo?.de && custos.periodo?.ate && <> Período da fatura: {custos.periodo.de.split("-").reverse().join("/")} a {custos.periodo.ate.split("-").reverse().join("/")}.</>}
        </p>
      </div>
    </div>
  );
}

const STATUS: Record<string, { rotulo: string; cls: string }> = {
  paid: { rotulo: "Pago", cls: "bg-entrada/10 text-[#9cc8f6] ring-entrada/20" },
  cancelled: { rotulo: "Cancelado", cls: "bg-negativo/10 text-negativo ring-negativo/20" },
  invalid: { rotulo: "Inválido", cls: "bg-negativo/10 text-negativo ring-negativo/20" },
  partially_refunded: { rotulo: "Devolução parcial", cls: "bg-alerta/10 text-alerta ring-alerta/20" },
  payment_required: { rotulo: "Aguardando pagamento", cls: "bg-white/[0.05] text-nevoa ring-white/10" },
  payment_in_process: { rotulo: "Pagamento em análise", cls: "bg-white/[0.05] text-nevoa ring-white/10" },
  confirmed: { rotulo: "Confirmado", cls: "bg-white/[0.05] text-nevoa ring-white/10" },
};

function Pedidos({ itens }: { itens: Awaited<ReturnType<typeof ultimosPedidos>> }) {
  if (!itens.length) return <p className="text-sm text-nevoa/60">Nenhum pedido ainda.</p>;
  const quando = (d: Date) => d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  return (
    <ul className="-mx-3 divide-y divide-white/[0.04]">
      {itens.map((p, n) => {
        const s = STATUS[p.status] ?? { rotulo: p.status, cls: "bg-white/[0.05] text-nevoa ring-white/10" };
        const item = p.itens[0];
        return (
          <li key={p.id} className="linha entra-suave flex items-start gap-4 rounded-lg px-3 py-3 text-sm" style={ordem(n)}>
            <span className="w-20 shrink-0 pt-0.5 text-xs tabular-nums text-nevoa/55">{quando(p.criado)}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-creme/95">{item?.titulo ?? "(sem item)"}{p.itens.length > 1 && <span className="text-nevoa/50"> + {p.itens.length - 1}</span>}</p>
              <p className="mt-0.5 truncate text-xs text-nevoa/50">
                {[p.unidades > 1 && `${p.unidades} un.`, item?.variacao, p.comprador && `@${p.comprador}`].filter(Boolean).join(" · ")}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="tabular-nums">{brl(p.total)}</p>
              <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] ring-1 ${s.cls}`}>{s.rotulo}</span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

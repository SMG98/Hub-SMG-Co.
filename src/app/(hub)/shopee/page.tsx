import { Suspense, type ReactNode } from "react";
import { brl, mesAnterior, mesCurto, nomeMes, nomeMesTitulo } from "@/lib/formato";
import { REDIRECT_URI, RETORNO_AUTOMATICO, aplicativo } from "@/modules/shopee/conta";
import {
  adsMes, maisVendidos, mesesComVendas, porDia, resumo, situacaoConta, ultimosPedidos,
} from "@/modules/shopee/consultas";
import { hojeSP } from "@/modules/mercado-livre/consultas";
import { IconeBalanca, IconeCaixa, IconeEtiqueta, IconeLista, IconeMeses, IconeRaio, IconeSeta, IconeTendencia } from "../../_ui/icones";
import { Cartao, Carregando, Indicador, SemLoja, Titulo, Variacao, ordem } from "../_ui/basicos";
import { AoVivo } from "../_ui/ao-vivo";
import { Barras } from "../_ui/barras";
import { Contador } from "../_ui/contador";
import { contexto } from "../_ui/contexto";
import { escolherMes } from "../_ui/mes";
import { SeletorMes } from "../_ui/seletor-mes";
import { Copiavel } from "../mercado-livre/_ui/formularios";
import { GraficoDiario } from "../mercado-livre/_ui/grafico-diario";
import { autorizar, desconectarConta, esquecerApp } from "./actions";
import { FormularioApp, FormularioRetorno } from "./_ui/formularios";

export const metadata = { title: "Shopee · HUB SMG & Co." };

const CONSOLE = "https://open.shopee.com/console";

export default function Shopee(props: PageProps<"/shopee">) {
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

async function Conteudo({ searchParams }: Pick<PageProps<"/shopee">, "searchParams">) {
  const { loja } = await contexto();
  if (!loja) return <SemLoja />;
  const params = await searchParams;
  const erro = typeof params.erro === "string" ? params.erro : undefined;
  const [app, conta] = await Promise.all([aplicativo(), situacaoConta(loja.id)]);

  if (!app?.partnerKey) return <Configurar erro={erro} lojaNome={loja.nome} />;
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
    <Titulo sobretitulo={<>{lojaNome} · Shopee</>} titulo="Vendas da Shopee em" destaque="tempo real."
      sub="O HUB lê suas vendas, o repasse de cada pedido e os Ads direto da Shopee, pela API oficial (só leitura). Conecte uma vez e os números se atualizam sozinhos." />
  );
}

const b = (t: ReactNode) => <b className="font-medium text-creme">{t}</b>;
const Aviso = ({ texto }: { texto?: string }) => texto
  ? <p className="entra mb-6 rounded-xl border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{texto}</p>
  : null;

function Configurar({ erro, lojaNome }: { erro?: string; lojaNome: string }) {
  return (
    <div>
      <Cabecalho lojaNome={lojaNome} />
      <Aviso texto={erro} />
      <ol className="space-y-5">
        <Passo n={1} i={1} titulo="Crie o aplicativo do HUB na Shopee">
          <ol className="list-decimal space-y-2 pl-5 marker:text-champanhe">
            <li>
              Entre no <a href={CONSOLE} target="_blank" rel="noreferrer" className="link-sutil text-champanhe">Shopee Open Platform</a>{" "}
              com a conta {b("principal")} da loja (subconta não funciona).
            </li>
            <li>
              Se for a primeira vez, a Shopee pede um cadastro de desenvolvedor. Escolha {b("Registered Business Seller")}{" "}
              (vendedor com empresa) e envie os dados do CNPJ. A Shopee analisa antes de liberar.
            </li>
            <li>Em {b("App Management")}, clique em {b("Create App")} e escolha o tipo {b("Seller In House System")}.</li>
            <li>Nome: {b("HUB SMG")}. Descrição: qualquer uma.</li>
            <li>Redirect URL Domain (endereço de retorno): <span className="ml-1 inline-flex align-middle"><Copiavel texto={REDIRECT_URI} /></span></li>
            <li>Lista de IPs (IP whitelist): {b("deixe desligada")}.</li>
            <li>
              Depois de criar, clique em {b("Go Live")} e envie. Quando a Shopee aprovar, aparecem o {b("Live Partner ID")}{" "}
              e a {b("Live Partner Key")}. Use esses, não os de teste (Test).
            </li>
          </ol>
        </Passo>
        <Passo n={2} i={2} titulo="Copie o Partner ID e a Partner Key para cá">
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
      <Aviso texto={erro} />
      <ol className="space-y-5">
        <Passo n={1} i={1} feito titulo="Aplicativo criado na Shopee"><div>Partner ID e Partner Key salvos.{" "}
          <form action={esquecerApp} className="inline"><button className="link-sutil text-xs text-nevoa/60">trocar</button></form></div>
        </Passo>
        <Passo n={2} i={2} titulo="Autorize o HUB">
          <p>
            Abre a tela da Shopee. Entre com a conta {b("principal")} da loja {b(lojaNome)}, confirme o código que chegar no celular,
            escolha a validade mais longa (ex.: {b("365 dias")}) e clique em {b("Confirm Authorization")}.
          </p>
          <form action={autorizar}>
            <button className="btn-primario h-12 px-6 text-sm">Autorizar na Shopee <IconeSeta tamanho={16} className="seta" /></button>
          </form>
        </Passo>
        {!RETORNO_AUTOMATICO && (
          <Passo n={3} i={3} titulo="Cole o endereço da página que abriu">
            <p>
              Depois de autorizar, abre uma página branca escrita {b("Example Domain")}. Ela é só um ponto de parada:
              clique na barra de endereço lá em cima, copie o endereço inteiro ({b("⌘C")}) e cole aqui ({b("⌘V")}).
              Ele tem {b("code=")} e {b("shop_id=")}, e o código vale só 10 minutos.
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

/** Dias que faltam até a data (negativo = já passou). */
function diasAte(d: Date | null) {
  return d ? Math.floor((d.getTime() - Date.now()) / 86_400_000) : null;
}

async function Painel({ lojaId, lojaNome, conta, mesPedido }: { lojaId: string; lojaNome: string; conta: Conta; mesPedido: unknown }) {
  const { hoje, ontem } = hojeSP();
  const mesHoje = hoje.slice(0, 7);
  const meses = await mesesComVendas(lojaId);
  if (!meses.includes(mesHoje)) meses.unshift(mesHoje);
  const mes = escolherMes(mesPedido, meses);
  const ant = mesAnterior(mes);

  const [rHoje, rOntem, rMes, rAnt, dias, top, ultimos, ads, adsAnt] = await Promise.all([
    resumo(lojaId, hoje), resumo(lojaId, ontem), resumo(lojaId, mes), resumo(lojaId, ant),
    porDia(lojaId, mes), maisVendidos(lojaId, mes), ultimosPedidos(lojaId, 12), adsMes(lojaId, mes), adsMes(lojaId, ant),
  ]);
  // Sobra depois de tudo que a Shopee segura e dos Ads (antes do custo do produto).
  const sobra = rMes.liquido - ads.custo;
  const sobraAnt = rAnt.liquido - adsAnt.custo;
  const rotAnt = mesCurto(ant);
  const pct = (v: number) => rMes.bruto ? `${((v / rMes.bruto) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "–";
  const progresso = progressoCarga(conta);
  const diasAutorizacao = diasAte(conta.autorizacaoAte);

  return (
    <div>
      <Titulo titulo="Shopee" destaque="ao vivo" sobretitulo={<>{lojaNome} · {conta.nome ?? `loja ${conta.shopId}`}</>}
        sub={<>Vendas lidas direto da Shopee. Os números se atualizam sozinhos enquanto esta tela está aberta.</>}>
        <div className="flex flex-col items-end gap-3">
          <AoVivo ultimaSync={conta.ultimaSync?.toISOString() ?? null} fontes={[{ url: "/shopee/sincronizar", nome: "Shopee" }]} />
          <SeletorMes meses={meses} atual={mes} base="/shopee" />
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

      {diasAutorizacao !== null && diasAutorizacao <= 15 && (
        <div className="entra mb-6 rounded-xl border border-alerta/25 bg-alerta/[0.06] px-4 py-3 text-sm text-alerta">
          A autorização da Shopee {diasAutorizacao < 0 ? "venceu" : `vence em ${diasAutorizacao} dia${diasAutorizacao === 1 ? "" : "s"}`}.
          Clique em Reconectar e autorize de novo (leva 1 minuto).
          <form action={desconectarConta} className="pt-2"><button className="btn-contorno h-9 px-4 text-xs">Reconectar</button></form>
        </div>
      )}

      {conta.adsErro && (
        <div className="entra mb-6 rounded-xl border border-alerta/25 bg-alerta/[0.06] px-4 py-3 text-sm text-alerta">
          Ads: {conta.adsErro}
          {/Reconectar/.test(conta.adsErro) && (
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
            <div className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-saida/10 blur-3xl" />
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
          <Indicador i={3} rotulo="Sobra depois da Shopee" valor={sobra} negativo={sobra < 0} icone={<IconeBalanca tamanho={16} />}
            detalhe={rMes.semRepasse > 0
              ? <>lendo o repasse de {rMes.semRepasse.toLocaleString("pt-BR")} pedidos…</>
              : <>{pct(sobra)} do vendido, depois de tarifas, frete e Ads · <Variacao atual={sobra} anterior={sobraAnt} rotulo={rotAnt} /></>} />
          <Indicador i={4} rotulo="Pedidos no mês" valor={rMes.pedidos} formato="inteiro" icone={<IconeLista tamanho={16} />}
            detalhe={<>{rMes.unidades.toLocaleString("pt-BR")} unidades · <Variacao atual={rMes.pedidos} anterior={rAnt.pedidos} rotulo={rotAnt} /></>} />
          <Indicador i={5} rotulo="Ticket médio" valor={rMes.ticket} icone={<IconeEtiqueta tamanho={16} />}
            detalhe={<>{rMes.cancelados} cancelado{rMes.cancelados === 1 ? "" : "s"} ({brl(rMes.valorCancelado)})</>} />
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-5">
          <Cartao i={6} titulo="Vendas por dia" sub={nomeMesTitulo(mes)} icone={<IconeMeses tamanho={16} />} className="lg:col-span-3">
            <GraficoDiario mes={mes} dias={dias} hoje={hoje} />
          </Cartao>
          <Cartao i={7} titulo="Para onde vai cada venda" sub={`Composição de ${mesCurto(mes)}`} icone={<IconeCaixa tamanho={16} />} className="lg:col-span-2"
            acao={<StatusAds adsSync={conta.adsSync} />}>
            <Composicao bruto={rMes.bruto} tarifas={rMes.tarifas} outros={rMes.outros} ads={ads.custo} adsReceita={ads.receita}
              sobra={sobra} semRepasse={rMes.semRepasse} />
          </Cartao>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-5">
          <Cartao i={8} titulo="Mais vendidos" sub={`Por valor em ${mesCurto(mes)}`} icone={<IconeEtiqueta tamanho={16} />} className="lg:col-span-2">
            <Barras cor="entrada" vazio="Nenhuma venda neste mês." itens={top} />
          </Cartao>
          <Cartao i={9} titulo="Últimos pedidos" sub="Os mais recentes primeiro" icone={<IconeLista tamanho={16} />} className="lg:col-span-3">
            <Pedidos itens={ultimos} />
          </Cartao>
        </div>

        <div className="entra text-[11px] text-nevoa/40" style={ordem(10)}>
          Vendido = valor dos produtos (com o desconto da loja) nos pedidos pagos e não cancelados. Tarifas = comissão, taxa de serviço
          e de transação da Shopee. Frete e outros = o resto que a Shopee segura antes do repasse (frete, cupons da loja, ajustes).
          Os repasses da Shopee que caem na conta continuam em Lançamentos; no Início, as vendas daqui substituem as entradas
          lançadas do canal Shopee nos meses cobertos, para não contar duas vezes.{" "}
          <form action={desconectarConta} className="inline"><button className="link-sutil">Desconectar a Shopee</button></form>
        </div>
      </div>
    </div>
  );
}

function StatusAds({ adsSync }: { adsSync: Date | null }) {
  if (!adsSync) return <span className="text-[11px] text-nevoa/45">lendo os Ads…</span>;
  const hora = adsSync.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
  return <span className="text-[11px] text-nevoa/45">Ads lidos às {hora} · a cada 10 min</span>;
}

function Composicao({ bruto, tarifas, outros, ads, adsReceita, sobra, semRepasse }: {
  bruto: number; tarifas: number; outros: number; ads: number; adsReceita: number; sobra: number; semRepasse: number;
}) {
  if (!bruto) return <p className="text-sm text-nevoa/60">Nenhuma venda neste mês.</p>;
  const partes = [
    { rotulo: "Fica com a loja", valor: sobra, cor: "bg-gradient-to-r from-champanhe-escuro to-champanhe-claro" },
    { rotulo: "Tarifas da Shopee", valor: tarifas, cor: "bg-saida" },
    { rotulo: "Frete e outros", valor: outros, cor: "bg-saida/60" },
    { rotulo: "Publicidade (Ads)", valor: ads, cor: "bg-[#c2410c]" },
  ];
  const roas = ads > 0 && adsReceita > 0 ? adsReceita / ads : null;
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
      {roas && <p className="mt-4 text-[11px] text-nevoa/50">Cada R$ 1 em Ads trouxe {brl(roas)} em vendas.</p>}
      {semRepasse > 0 && (
        <p className="mt-4 flex items-center gap-2 text-[11px] text-alerta/90">
          <i className="pulso size-1.5 rounded-full bg-alerta" />
          Lendo o repasse de {semRepasse.toLocaleString("pt-BR")} pedido{semRepasse === 1 ? "" : "s"}; a sobra ainda vai baixar um pouco.
        </p>
      )}
      <p className="mt-4 border-t border-white/[0.06] pt-3 text-[11px] text-nevoa/45">
        Antes do custo do produto. Enquanto o pedido não é concluído, o repasse é a previsão da Shopee e é relido a cada 6 horas.
      </p>
    </div>
  );
}

const STATUS: Record<string, { rotulo: string; cls: string }> = {
  UNPAID: { rotulo: "Aguardando pagamento", cls: "bg-white/[0.05] text-nevoa ring-white/10" },
  READY_TO_SHIP: { rotulo: "A enviar", cls: "bg-entrada/10 text-[#9cc8f6] ring-entrada/20" },
  PROCESSED: { rotulo: "A enviar", cls: "bg-entrada/10 text-[#9cc8f6] ring-entrada/20" },
  RETRY_SHIP: { rotulo: "A enviar", cls: "bg-entrada/10 text-[#9cc8f6] ring-entrada/20" },
  SHIPPED: { rotulo: "Enviado", cls: "bg-entrada/10 text-[#9cc8f6] ring-entrada/20" },
  TO_CONFIRM_RECEIVE: { rotulo: "Entregue", cls: "bg-entrada/10 text-[#9cc8f6] ring-entrada/20" },
  COMPLETED: { rotulo: "Concluído", cls: "bg-emerald-400/10 text-emerald-300 ring-emerald-400/20" },
  IN_CANCEL: { rotulo: "Cancelando", cls: "bg-alerta/10 text-alerta ring-alerta/20" },
  TO_RETURN: { rotulo: "Devolução", cls: "bg-alerta/10 text-alerta ring-alerta/20" },
  CANCELLED: { rotulo: "Cancelado", cls: "bg-negativo/10 text-negativo ring-negativo/20" },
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
                {[p.unidades > 1 && `${p.unidades} un.`, item?.variacao, p.comprador && `@${p.comprador}`,
                  p.repasse !== null && `repasse ${brl(p.repasse)}`].filter(Boolean).join(" · ")}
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

import Link from "next/link";
import { Suspense } from "react";
import { brl, dataBR } from "@/lib/formato";
import { projecaoCaixa, type BaseProjecao } from "@/modules/financeiro/caixa";
import { IconeBalanca, IconeCarteira, IconeRelogio, IconeRepetir } from "../../_ui/icones";
import { Cartao, Carregando, SemLoja, Titulo, ordem } from "../_ui/basicos";
import { Contador } from "../_ui/contador";
import { contexto } from "../_ui/contexto";
import { JanelaSaldo } from "./janela-saldo";
import { Projecao } from "./projecao";

export const metadata = { title: "Fluxo de caixa · HUB SMG & Co." };

export default function Caixa(props: PageProps<"/caixa">) {
  return (
    <div className="mx-auto max-w-[1280px]">
      <Suspense fallback={<div className="space-y-6"><Carregando altura="h-40" /><Carregando altura="h-36" /><Carregando altura="h-96" /></div>}>
        <Conteudo searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

const neg = (v: number) => (v < 0 ? "text-negativo" : "");
const NOME_BASE: Record<BaseProjecao, string> = { caixa: "Pelo caixa", vendas: "Pelas vendas do ML" };

async function Conteudo({ searchParams }: Pick<PageProps<"/caixa">, "searchParams">) {
  const { loja } = await contexto();
  if (!loja) return <SemLoja />;
  const pedida = (await searchParams).base === "vendas" ? "vendas" : "caixa";
  const p = await projecaoCaixa(loja.id, pedida);
  const { saldo, ritmo } = p;
  const fim = p.marcos[2];

  return (
    <div>
      <Titulo sobretitulo={<>{loja.nome} · Fluxo de caixa</>} titulo="O caixa dos" destaque="próximos 90 dias"
        sub="Quanto deve ter na conta daqui a 30, 60 e 90 dias, mantendo o ritmo atual e já descontando as contas fixas e o que está a pagar.">
        <JanelaSaldo hoje={p.hoje} destaque={!saldo.origem} rotuloBotao={saldo.origem ? "Atualizar saldo" : "Informar saldo de hoje"} />
      </Titulo>

      {saldo.tabelaFalta && (
        <p className="entra mb-6 rounded-xl border border-alerta/30 bg-alerta/[0.06] px-4 py-3 text-sm text-alerta">
          Falta um passo: no Terminal, dentro da pasta do HUB, rode <code className="rounded bg-abismo px-1.5 py-0.5">npm run db:migrate</code> para poder guardar o saldo.
        </p>
      )}

      {/* Saldo de hoje + veredito */}
      <section className="cartao entra relative mb-6 overflow-hidden p-6 sm:p-8" style={ordem(1)}>
        <div className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-champanhe/10 blur-3xl" />
        <div className="relative grid gap-8 lg:grid-cols-[1fr_1.3fr] lg:items-center">
          <div>
            <p className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.2em] text-nevoa/60">
              <IconeCarteira tamanho={15} className="text-champanhe" /> Na conta hoje
            </p>
            <p className={`mt-4 font-display text-6xl leading-none tracking-tight ${neg(saldo.hoje)}`}>
              <Contador valor={saldo.hoje} atraso={200} />
            </p>
            <p className="mt-3 text-xs text-nevoa/55">
              {saldo.origem === "informado" && <>Saldo informado em {dataBR(saldo.data)}{saldo.movimentos ? <> {saldo.movimentos > 0 ? "+" : "−"} {brl(Math.abs(saldo.movimentos))} lançados depois</> : null}.</>}
              {saldo.origem === "fechamento" && <>Saldo &quot;na conta&quot; do último fechamento ({dataBR(saldo.data)}){saldo.movimentos ? <> {saldo.movimentos > 0 ? "+" : "−"} {brl(Math.abs(saldo.movimentos))} lançados depois</> : null}. Informe o saldo de hoje para ficar mais preciso.</>}
              {!saldo.origem && <>Ainda não sei quanto tem na conta, então o gráfico parte de zero e mostra só quanto o caixa vai crescer ou diminuir.</>}
            </p>
          </div>
          <div className="rounded-2xl border border-champanhe/15 bg-champanhe/[0.04] p-5">
            <p className="font-display text-2xl leading-snug">
              {!ritmo ? "Ainda não há histórico suficiente para projetar o caixa."
                : p.negativoEm ? <>Atenção: no ritmo atual, o caixa fica <em className="text-negativo">negativo em {dataBR(p.negativoEm).slice(0, 5)}</em>.</>
                : fim.saldo >= saldo.hoje ? <>No ritmo atual, o caixa <em className="texto-dourado pr-1">cresce {brl(fim.saldo - saldo.hoje)}</em> em 90 dias.</>
                : <>No ritmo atual, o caixa <em className="text-negativo">encolhe {brl(saldo.hoje - fim.saldo)}</em> em 90 dias.</>}
            </p>
            {ritmo && (
              <p className="mt-3 text-sm text-nevoa/70">
                O momento mais apertado é <span className="text-creme">{dataBR(p.menor.data).slice(0, 5)}</span>, com <span className={`whitespace-nowrap tabular-nums ${neg(p.menor.saldo) || "text-creme"}`}>{brl(p.menor.saldo)}</span>.
                {" "}Sobra média de <span className={`whitespace-nowrap tabular-nums ${neg(ritmo.sobraDia) || "text-creme"}`}>{brl(ritmo.sobraDia)}</span> por dia antes das contas fixas.
              </p>
            )}
          </div>
        </div>
      </section>

      <div className="mb-6">
        <Projecao dias={p.dias} marcos={p.marcos} saldoHoje={saldo.hoje} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Cartao i={6} titulo="Contas a pagar no período" sub={`${p.contas.length} nos próximos 90 dias · ${brl(p.contas.reduce((s, c) => s + c.valor, 0))}`}
          icone={<IconeRepetir tamanho={16} />}>
          {p.contas.length ? (
            <ul className="divide-y divide-white/[0.05]">
              {p.contas.map((c, i) => (
                <li key={i} className="linha entra-suave flex items-center gap-4 rounded-lg px-2 py-2.5 text-sm" style={ordem(i)}>
                  <span className="w-14 shrink-0 tabular-nums text-nevoa/60">{dataBR(c.data).slice(0, 5)}</span>
                  <span className="min-w-0 flex-1 truncate">{c.descricao}</span>
                  {c.atrasada
                    ? <span className="rounded-full bg-alerta/10 px-2 py-0.5 text-[10px] text-alerta ring-1 ring-alerta/30">atrasada</span>
                    : <span className="rounded-full bg-white/[0.04] px-2 py-0.5 text-[10px] text-nevoa/60 ring-1 ring-white/10">{c.tipo === "recorrente" ? "conta fixa" : "a pagar"}</span>}
                  <span className="w-28 shrink-0 text-right tabular-nums text-saida">−{brl(c.valor)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-nevoa/60">Nenhuma conta fixa ou pendente nos próximos 90 dias.</p>}
        </Cartao>

        <Cartao i={7} titulo="Como o HUB calcula" icone={<IconeBalanca tamanho={16} />}
          acao={p.disponiveis.length > 1 && (
            <div className="flex gap-1 rounded-full bg-white/[0.03] p-1 text-xs ring-1 ring-white/[0.06]">
              {p.disponiveis.map((b) => (
                <Link key={b} href={b === "caixa" ? "/caixa" : "/caixa?base=vendas"} scroll={false}
                  className={`whitespace-nowrap rounded-full px-3 py-1 transition duration-300 ${ritmo?.base === b ? "bg-champanhe/15 text-champanhe-claro ring-1 ring-champanhe/40" : "text-nevoa/60 hover:text-creme"}`}>
                  {NOME_BASE[b]}
                </Link>
              ))}
            </div>
          )}>
          {ritmo ? (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/[0.05]">
                  <p className="text-[10px] uppercase tracking-[0.18em] text-nevoa/50">Entra por dia</p>
                  <p className="mt-1 tabular-nums text-entrada">{brl(ritmo.entradaDia)}</p>
                </div>
                <div className="rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/[0.05]">
                  <p className="text-[10px] uppercase tracking-[0.18em] text-nevoa/50">Sai por dia</p>
                  <p className="mt-1 tabular-nums text-saida">{brl(ritmo.saidaDia)}</p>
                </div>
              </div>
              <p className="text-nevoa/70">
                {ritmo.base === "caixa" ? "Pelo caixa" : "Pelas vendas"}: {ritmo.como} ({dataBR(ritmo.de).slice(0, 5)} a {dataBR(ritmo.ate).slice(0, 5)}).
              </p>
              <p className="text-nevoa/70">
                As contas fixas entram no dia do vencimento, e os lançamentos pendentes no dia marcado (os atrasados, hoje).
                A faixa vai do pior ao melhor trecho do histórico.
              </p>
              <p className="flex items-start gap-2 text-xs text-nevoa/50">
                <IconeRelogio tamanho={14} className="mt-0.5 shrink-0" />
                É uma estimativa: quanto mais em dia estiverem os lançamentos e o saldo informado, mais certeira fica.
              </p>
            </div>
          ) : (
            <p className="text-sm text-nevoa/70">Assim que houver lançamentos (ou vendas do Mercado Livre e um mês fechado), o HUB calcula o ritmo do caixa.</p>
          )}
        </Cartao>
      </div>
    </div>
  );
}

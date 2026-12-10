import { brl, dataBR, mesCurto } from "@/lib/formato";
import type { PainelRecorrencias, Recorrencia, SituacaoMes } from "@/modules/financeiro/recorrencias";
import { IconeChevronBaixo, IconeRepetir } from "../../_ui/icones";
import { Cartao, Indicador, ordem } from "../_ui/basicos";
import { BotaoLancar } from "./botao-lancar";

/** Aba "Despesas recorrentes": cada conta fixa com o histórico mês a mês. */
export function Recorrentes({ painel }: { painel: PainelRecorrencias }) {
  const { hoje, itens } = painel;
  const ativas = itens.filter((r) => !r.encerrada);
  const desde = itens.map((r) => r.inicio).filter(Boolean).sort()[0];

  return (
    <div className="space-y-6">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <Indicador i={1} rotulo="Custo fixo por mês" valor={painel.custoMensal}
          detalhe={`${painel.qtdAtivas} despesa${painel.qtdAtivas === 1 ? "" : "s"} ativa${painel.qtdAtivas === 1 ? "" : "s"}`} />
        <Indicador i={2} rotulo={`Lançadas em ${mesCurto(hoje)}`} valor={painel.lancadasNoMes} formato="inteiro"
          detalhe={`de ${ativas.length} que vencem este mês`} />
        <Indicador i={3} rotulo={`Falta lançar em ${mesCurto(hoje)}`} valor={painel.faltaNoMes}
          detalhe={painel.faltaNoMes ? <span className="inline-flex items-center gap-1.5"><i className="pulso size-1.5 rounded-full bg-alerta" />use o botão em cada despesa</span> : "tudo lançado"} />
        <Indicador i={4} rotulo="Pago no histórico" valor={painel.totalPago}
          detalhe={`${painel.qtdPagos} pagamento${painel.qtdPagos === 1 ? "" : "s"}${desde ? ` desde ${mesCurto(desde)}` : ""}`} />
      </div>

      {itens.length ? (
        <div className="grid gap-6 xl:grid-cols-2">
          {itens.map((r, n) => <CartaoRecorrente key={r.id} r={r} hoje={hoje} i={5 + n} />)}
        </div>
      ) : (
        <Cartao i={5} titulo="Despesas recorrentes" icone={<IconeRepetir tamanho={16} />}>
          <p className="text-sm text-nevoa/70">Nenhuma despesa recorrente cadastrada. Use o botão Nova recorrente.</p>
        </Cartao>
      )}

      <p className="entra px-1 text-xs leading-relaxed text-nevoa/45" style={ordem(6 + itens.length)}>
        Histórico trazido do painel antigo. Pagamentos digitados à mão com o mesmo nome também contam no mês certo.
        Para cadastrar uma nova, use o botão Nova recorrente. Editar ou encerrar uma recorrente ainda não dá por aqui.
      </p>
    </div>
  );
}

const corMes: Record<SituacaoMes, string> = {
  pago: "bg-champanhe/[0.13] text-champanhe-claro ring-champanhe/30",
  pendente: "bg-alerta/10 text-alerta ring-alerta/30",
  falta: "bg-negativo/[0.06] text-negativo ring-negativo/35",
  futuro: "bg-white/[0.02] text-nevoa/35 ring-white/[0.06]",
};
const textoMes: Record<SituacaoMes, string> = { pago: "pago", pendente: "a pagar", falta: "não lançado", futuro: "a vencer" };

function CartaoRecorrente({ r, hoje, i }: { r: Recorrencia; hoje: string; i: number }) {
  const parcelado = r.tipo === "parcelamento" && r.parcelas;
  const feitas = r.parcelaAtual ?? 0;
  const rotuloLancar = `Lançar ${mesCurto(hoje)}`;
  const resumo = `${brl(r.valor)} em ${dataBR(r.vencimentoHoje)}`;

  return (
    <section className={`cartao cartao-elevavel entra flex flex-col p-6 ${r.encerrada ? "opacity-60" : ""}`} style={ordem(i)}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-saida/[0.08] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#f3b08b] ring-1 ring-saida/20">
              {r.categoria ?? "Sem categoria"}
            </span>
            <span className="rounded-full bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-nevoa/70 ring-1 ring-white/[0.08]">
              {parcelado ? `Parcelado em ${r.parcelas}×` : "Todo mês"}
            </span>
            {r.encerrada && <span className="text-[10px] uppercase tracking-[0.16em] text-nevoa/50">encerrada</span>}
          </div>
          <h3 className="mt-3 font-display text-[1.9rem] leading-tight text-creme">{r.descricao}</h3>
          <p className="mt-1 text-xs text-nevoa/55">
            {[r.dia && `vence dia ${r.dia}`, [r.conta, r.meio].filter(Boolean).join(" · "), r.inicio && `desde ${mesCurto(r.inicio)}`]
              .filter(Boolean).join("  ·  ")}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-display text-[2rem] leading-none tabular-nums text-champanhe-claro">{brl(r.valor)}</p>
          <p className="mt-1 text-[10px] uppercase tracking-[0.18em] text-nevoa/45">{parcelado ? "por parcela" : "por mês"}</p>
        </div>
      </div>

      {parcelado && (
        <div className="mt-5">
          <div className="flex justify-between text-xs text-nevoa/60">
            <span>Parcela <b className="font-semibold text-creme">{feitas}</b> de {r.parcelas}</span>
            <span>{r.parcelas! - feitas > 0 ? `faltam ${brl((r.parcelas! - feitas) * r.valor)}` : "quitado"}{r.fim && ` · última em ${mesCurto(r.fim)}`}</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
            <div className="barra-estica h-full rounded-full bg-gradient-to-r from-champanhe-escuro to-champanhe-claro"
              style={{ width: `${Math.min(100, (feitas / r.parcelas!) * 100)}%` }} />
          </div>
        </div>
      )}

      <div className="mt-5">
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-nevoa/45">Mês a mês</p>
        <ul className="flex flex-wrap gap-1.5">
          {r.meses.map((m, n) => (
            <li key={m.mes} title={`${mesCurto(m.mes)}: ${textoMes[m.situacao]}${m.valor ? ` · ${brl(m.valor)}` : ""}`}
              className={`entra-suave flex min-w-[3.6rem] flex-col items-center rounded-lg px-2 py-1.5 ring-1 transition-transform duration-300 hover:-translate-y-0.5 ${corMes[m.situacao]} ${m.mes === hoje ? "outline outline-1 outline-offset-2 outline-champanhe/40" : ""}`}
              style={ordem(n)}>
              <span className="text-[11px] font-medium">{mesCurto(m.mes)}</span>
              <span className="text-[9px] uppercase tracking-wider opacity-75">{m.situacao === "pago" ? "✓" : textoMes[m.situacao]}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
        <div className="text-xs text-nevoa/60">
          Pago até agora: <b className="font-semibold text-creme">{brl(r.totalPago)}</b>
          <span className="text-nevoa/40"> · {r.qtdPagos} pagamento{r.qtdPagos === 1 ? "" : "s"}</span>
          {r.atrasados.length > 0 && (
            <p className="mt-1 text-negativo/90">Sem lançamento em {r.atrasados.map(mesCurto).join(", ")}</p>
          )}
        </div>
        {r.situacaoHoje === "falta" && <BotaoLancar id={r.id} rotulo={rotuloLancar} resumo={resumo} />}
        {r.situacaoHoje === "pago" && <span className="text-xs text-champanhe-claro">✓ {mesCurto(hoje)} lançado</span>}
        {r.situacaoHoje === "pendente" && (
          <span className="flex items-center gap-1.5 text-xs text-alerta"><i className="pulso size-1.5 rounded-full bg-alerta" />{mesCurto(hoje)} a pagar</span>
        )}
      </div>

      {r.pagamentos.length > 0 && (
        <details className="detalhes group/det mt-4 rounded-xl ring-1 ring-white/[0.06]">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-[11px] font-medium uppercase tracking-[0.18em] text-nevoa/60 transition hover:text-champanhe-claro">
            Histórico de pagamentos ({r.pagamentos.length})
            <IconeChevronBaixo tamanho={15} className="transition-transform duration-500 group-open/det:rotate-180" />
          </summary>
          <div className="border-t border-white/[0.06] px-4 py-2">
            <ul className="divide-y divide-white/[0.04] text-sm">
              {r.pagamentos.map((p) => (
                <li key={p.id} className="flex items-baseline justify-between gap-4 py-2.5">
                  <span className="min-w-0">
                    <span className="tabular-nums text-nevoa/55">{dataBR(p.data)}</span>
                    <span className="ml-3 text-creme/90">{p.descricao}</span>
                    {p.mes !== p.data.slice(0, 7) && <span className="ml-2 text-xs text-nevoa/45">ref. {mesCurto(p.mes)}</span>}
                  </span>
                  <span className="shrink-0 text-right tabular-nums">
                    − {brl(p.valor)}
                    {p.status === "pendente" && <span className="ml-2 text-[10px] font-semibold uppercase tracking-wider text-alerta">a pagar</span>}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </details>
      )}
    </section>
  );
}

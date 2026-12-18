"use client";

import { startTransition, useActionState, useState } from "react";
import { IconeCheck, IconeX } from "../../_ui/icones";
import { pagarConta, type EstadoBaixa } from "../lancamentos/actions";

const hoje = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

/** "Dar baixa" numa conta a pagar: pergunta a data em que foi paga (hoje por padrão) e confirma. */
export function BotaoPagar({ id, rotulo = "Pagar" }: { id: string; rotulo?: string }) {
  const [aberto, setAberto] = useState(false);
  const [data, setData] = useState("");
  const [estado, acao, salvando] = useActionState<EstadoBaixa, FormData>(pagarConta, {});

  if (estado.ok) {
    return <span className="entra inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300"><IconeCheck tamanho={13} />Pago</span>;
  }

  function confirmar() {
    const f = new FormData();
    f.set("id", id);
    f.set("data", data);
    startTransition(() => acao(f));
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      {aberto ? (
        <span className="entra inline-flex items-center gap-1.5">
          <input type="date" value={data} max={hoje()} onChange={(e) => setData(e.target.value)} aria-label="Data do pagamento"
            className="campo h-8 w-[8.5rem] px-2 text-xs" />
          <button type="button" onClick={confirmar} disabled={salvando || !data} className="btn-primario h-8 px-3 text-xs">
            <IconeCheck tamanho={13} />{salvando ? "…" : "Confirmar"}
          </button>
          <button type="button" onClick={() => setAberto(false)} disabled={salvando} aria-label="Cancelar"
            className="btn-contorno h-8 px-2 text-xs"><IconeX tamanho={13} /></button>
        </span>
      ) : (
        <button type="button" onClick={() => { setData(hoje()); setAberto(true); }}
          className="group/pagar inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[11px] font-medium text-champanhe-claro ring-1 ring-champanhe/30 transition hover:bg-champanhe/10 hover:ring-champanhe/60">
          <IconeCheck tamanho={12} className="transition-transform duration-300 group-hover/pagar:scale-125" />{rotulo}
        </button>
      )}
      {estado.erro && <span className="max-w-56 text-right text-[11px] text-negativo">{estado.erro}</span>}
    </span>
  );
}

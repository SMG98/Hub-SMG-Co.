"use client";

import { startTransition, useActionState, useState } from "react";
import { IconeCheck, IconeMais, IconeX } from "../../_ui/icones";
import { lancarRecorrente, type EstadoRecorrente } from "./actions";

/** "Lançar dez/26": pede confirmação antes, porque ainda não dá para excluir lançamento. */
export function BotaoLancar({ id, rotulo, resumo }: { id: string; rotulo: string; resumo: string }) {
  const [confirmando, setConfirmando] = useState(false);
  const [estado, acao, salvando] = useActionState<EstadoRecorrente, FormData>(lancarRecorrente, {});

  function lancar() {
    const f = new FormData();
    f.set("id", id);
    startTransition(() => acao(f));
  }

  if (estado.ok) {
    return <span className="inline-flex items-center gap-1.5 text-xs text-champanhe-claro"><IconeCheck tamanho={14} />{estado.ok}</span>;
  }
  return (
    <div className="flex flex-col items-end gap-1.5">
      {confirmando ? (
        <div className="flex items-center gap-2">
          <span className="text-xs text-nevoa/70">{resumo}?</span>
          <button type="button" onClick={lancar} disabled={salvando} className="btn-primario h-9 px-4 text-xs">
            <IconeCheck tamanho={14} />{salvando ? "Lançando…" : "Confirmar"}
          </button>
          <button type="button" onClick={() => setConfirmando(false)} disabled={salvando} aria-label="Cancelar"
            className="btn-contorno h-9 px-3 text-xs"><IconeX tamanho={14} /></button>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirmando(true)} className="btn-contorno h-9 px-4 text-xs">
          <IconeMais tamanho={14} />{rotulo}
        </button>
      )}
      {estado.erro && <p className="text-xs text-negativo">{estado.erro}</p>}
    </div>
  );
}

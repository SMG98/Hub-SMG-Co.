"use client";

import { useActionState } from "react";
import { IconeSeta } from "../../../_ui/icones";
import { colarRetorno, salvarApp, type Estado } from "../actions";

const rotulo = "text-[10px] font-semibold uppercase tracking-[0.2em] text-nevoa/55";

function Erro({ texto }: { texto?: string }) {
  if (!texto) return null;
  return <p role="alert" className="entra rounded-xl border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{texto}</p>;
}

export function FormularioApp() {
  const [estado, acao, enviando] = useActionState<Estado, FormData>(salvarApp, {});
  return (
    <form action={acao} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-2">
          <span className={rotulo}>Live Partner ID</span>
          <input name="partnerId" inputMode="numeric" autoComplete="off" required className="campo px-4 py-3" placeholder="2012345" />
        </label>
        <label className="space-y-2">
          <span className={rotulo}>Live Partner Key</span>
          <input name="partnerKey" type="password" autoComplete="off" required className="campo px-4 py-3" placeholder="••••••••••••••••" />
        </label>
      </div>
      <Erro texto={estado.erro} />
      <button disabled={enviando} className="btn-primario h-12 px-6 text-sm">
        {enviando ? "Salvando…" : <>Salvar e continuar <IconeSeta tamanho={16} className="seta" /></>}
      </button>
      <p className="text-xs text-nevoa/45">A Partner Key fica guardada cifrada no banco do HUB. Ninguém precisa vê-la de novo.</p>
    </form>
  );
}

export function FormularioRetorno() {
  const [estado, acao, enviando] = useActionState<Estado, FormData>(colarRetorno, {});
  return (
    <form action={acao} className="space-y-4">
      <label className="block space-y-2">
        <span className={rotulo}>Endereço da página que abriu</span>
        <input name="endereco" autoComplete="off" required className="campo px-4 py-3 font-mono text-sm"
          placeholder="https://example.com/?code=…&shop_id=…" />
      </label>
      <Erro texto={estado.erro} />
      <button disabled={enviando} className="btn-primario h-12 px-6 text-sm">
        {enviando ? "Conectando…" : <>Concluir conexão <IconeSeta tamanho={16} className="seta" /></>}
      </button>
    </form>
  );
}

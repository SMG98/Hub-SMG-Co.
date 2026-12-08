"use client";

import { useActionState, useState } from "react";
import { IconeCheck, IconeCopiar, IconeSeta } from "../../../_ui/icones";
import { colarRetorno, salvarApp, type Estado } from "../actions";

const rotulo = "text-[10px] font-semibold uppercase tracking-[0.2em] text-nevoa/55";

function Erro({ texto }: { texto?: string }) {
  if (!texto) return null;
  return <p role="alert" className="entra rounded-xl border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{texto}</p>;
}

/** Texto com botão "copiar" (para o endereço de retorno). */
export function Copiavel({ texto }: { texto: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" onClick={async () => { await navigator.clipboard.writeText(texto); setOk(true); setTimeout(() => setOk(false), 1800); }}
      className="group/copiar inline-flex max-w-full items-center gap-2 rounded-lg border border-champanhe/25 bg-champanhe/[0.06] px-3 py-1.5 font-mono text-xs text-champanhe-claro transition hover:border-champanhe/60">
      <span className="truncate">{texto}</span>
      {ok ? <IconeCheck tamanho={14} className="shrink-0 text-emerald-300" /> : <IconeCopiar tamanho={14} className="shrink-0 opacity-60 transition group-hover/copiar:opacity-100" />}
      <span className="sr-only">{ok ? "Copiado" : "Copiar"}</span>
    </button>
  );
}

export function FormularioApp() {
  const [estado, acao, enviando] = useActionState<Estado, FormData>(salvarApp, {});
  return (
    <form action={acao} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-2">
          <span className={rotulo}>App ID</span>
          <input name="clientId" inputMode="numeric" autoComplete="off" required className="campo px-4 py-3" placeholder="1234567890123456" />
        </label>
        <label className="space-y-2">
          <span className={rotulo}>Chave secreta</span>
          <input name="clientSecret" type="password" autoComplete="off" required className="campo px-4 py-3" placeholder="••••••••••••••••" />
        </label>
      </div>
      <Erro texto={estado.erro} />
      <button disabled={enviando} className="btn-primario h-12 px-6 text-sm">
        {enviando ? "Salvando…" : <>Salvar e continuar <IconeSeta tamanho={16} className="seta" /></>}
      </button>
      <p className="text-xs text-nevoa/45">A chave fica guardada cifrada no banco do HUB. Ninguém precisa vê-la de novo.</p>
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
          placeholder="https://www.google.com.br/?code=TG-…" />
      </label>
      <Erro texto={estado.erro} />
      <button disabled={enviando} className="btn-primario h-12 px-6 text-sm">
        {enviando ? "Conectando…" : <>Concluir conexão <IconeSeta tamanho={16} className="seta" /></>}
      </button>
    </form>
  );
}

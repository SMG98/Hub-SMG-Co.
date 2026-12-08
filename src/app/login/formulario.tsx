"use client";

import { useActionState } from "react";
import { IconeSeta } from "../_ui/icones";
import { entrar, type EstadoLogin } from "./actions";

const campo = "campo px-4 py-3.5";
const rotulo = "text-[10px] font-semibold uppercase tracking-[0.2em] text-nevoa/55";

export function FormularioLogin() {
  const [estado, acao, enviando] = useActionState<EstadoLogin, FormData>(entrar, {});

  return (
    <form action={acao} className="space-y-5">
      <div className="space-y-2">
        <label htmlFor="usuario" className={rotulo}>Usuário</label>
        <input id="usuario" name="usuario" autoComplete="username" autoCapitalize="none" required
          defaultValue={estado.usuario} className={campo} placeholder="seu usuário" />
      </div>
      <div className="space-y-2">
        <label htmlFor="senha" className={rotulo}>Senha</label>
        <input id="senha" name="senha" type="password" autoComplete="current-password" required
          className={campo} placeholder="••••••••" />
      </div>
      {estado.erro && (
        <p role="alert" className="entra rounded-xl border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{estado.erro}</p>
      )}
      <button type="submit" disabled={enviando} className="btn-primario mt-2 h-[52px] w-full text-[15px]">
        {enviando
          ? <><span className="size-4 animate-spin rounded-full border-2 border-abismo/30 border-t-abismo" />Entrando...</>
          : <>Entrar <IconeSeta tamanho={17} className="seta" /></>}
      </button>
    </form>
  );
}

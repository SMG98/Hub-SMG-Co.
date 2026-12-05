"use client";

import { useActionState } from "react";
import { entrar, type EstadoLogin } from "./actions";

const campo =
  "w-full rounded-lg border border-marinho-borda bg-marinho px-4 py-3 text-creme placeholder:text-nevoa/40 outline-none transition focus:border-nevoa";

export function FormularioLogin() {
  const [estado, acao, enviando] = useActionState<EstadoLogin, FormData>(entrar, {});

  return (
    <form action={acao} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="usuario" className="text-sm text-nevoa">Usuário</label>
        <input id="usuario" name="usuario" autoComplete="username" autoCapitalize="none" required
          defaultValue={estado.usuario} className={campo} placeholder="seu usuário" />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="senha" className="text-sm text-nevoa">Senha</label>
        <input id="senha" name="senha" type="password" autoComplete="current-password" required
          className={campo} placeholder="••••••••" />
      </div>
      {estado.erro && (
        <p role="alert" className="rounded-lg bg-red-500/10 px-4 py-2.5 text-sm text-red-300">{estado.erro}</p>
      )}
      <button type="submit" disabled={enviando}
        className="w-full rounded-lg bg-creme py-3 font-semibold text-marinho transition hover:bg-white disabled:opacity-60">
        {enviando ? "Entrando..." : "Entrar"}
      </button>
    </form>
  );
}

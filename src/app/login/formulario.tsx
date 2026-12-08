"use client";

import { useActionState, useEffect, useRef } from "react";
import { useAbertura } from "../_ui/abertura";
import { IconeSeta } from "../_ui/icones";
import { prepararAudio } from "../_ui/som";
import { entrar, type EstadoLogin } from "./actions";

const campo = "campo px-4 py-3.5";
const rotulo = "text-[10px] font-semibold uppercase tracking-[0.2em] text-nevoa/55";

export function FormularioLogin() {
  const [estado, acao, enviando] = useActionState<EstadoLogin, FormData>(entrar, {});
  const { iniciar } = useAbertura();
  const botao = useRef<HTMLButtonElement>(null);

  // Login certo: abre a cortina a partir do botão e segue para o Início.
  useEffect(() => {
    if (!estado.ok) return;
    const r = botao.current?.getBoundingClientRect();
    iniciar(estado.nome ?? "", r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : undefined);
  }, [estado, iniciar]);

  const entrou = !!estado.ok;

  return (
    // onSubmit libera o áudio (o navegador só toca som depois de um clique/tecla).
    <form action={acao} onSubmit={() => prepararAudio()} className="space-y-5">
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
      <button ref={botao} type="submit" disabled={enviando || entrou} className="btn-primario mt-2 h-[52px] w-full text-[15px]">
        {entrou
          ? <>Acesso liberado <span aria-hidden>✓</span></>
          : enviando
            ? <><span className="size-4 animate-spin rounded-full border-2 border-abismo/30 border-t-abismo" />Entrando...</>
            : <>Entrar <IconeSeta tamanho={17} className="seta" /></>}
      </button>
    </form>
  );
}

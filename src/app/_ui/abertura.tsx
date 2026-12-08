"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { somAbertura, somRevela } from "./som";

/**
 * Abertura depois do login: uma cortina cobre a tela a partir do botão "Entrar",
 * mostra a logo e o nome com um som executivo, e sobe revelando o Início.
 * Fica no layout raiz para sobreviver à troca de página (login → Início) sem corte.
 */

type Fase = "parado" | "entrando" | "revelando";
type Origem = { x: number; y: number };

const Ctx = createContext<{ iniciar: (nome: string, origem?: Origem) => void }>({ iniciar: () => {} });
export const useAbertura = () => useContext(Ctx);

/** Pequenos atrasos para o roteiro da animação. */
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Espera o Início desenhar os cartões (ou desiste depois de um tempo). */
async function esperarPainel(limite = 3500) {
  const t0 = performance.now();
  while (performance.now() - t0 < limite) {
    if (location.pathname !== "/login" && document.querySelector("main .cartao")) return;
    await espera(80);
  }
}

export function AberturaProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [fase, setFase] = useState<Fase>("parado");
  const [nome, setNome] = useState("");
  const [origem, setOrigem] = useState<Origem>({ x: 50, y: 50 });
  const rodando = useRef(false);

  const iniciar = useCallback((n: string, o?: Origem) => {
    if (rodando.current) return;
    rodando.current = true;
    const calma = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setNome(n.split(" ")[0]);
    if (o) setOrigem({ x: (o.x / innerWidth) * 100, y: (o.y / innerHeight) * 100 });
    // Segura as animações de entrada do Início enquanto a cortina está fechada.
    document.documentElement.classList.add("abrindo");
    setFase("entrando");
    somAbertura();

    (async () => {
      await espera(calma ? 200 : 650);
      router.replace("/");
      await Promise.all([espera(calma ? 400 : 2300), esperarPainel()]);
      setFase("revelando");
      somRevela();
      await espera(calma ? 50 : 180);
      document.documentElement.classList.remove("abrindo");
      window.dispatchEvent(new Event("hub:revelado"));
      await espera(calma ? 100 : 1300);
      setFase("parado");
      rodando.current = false;
    })();
  }, [router]);

  // Segurança: se algo der errado, nunca deixar a tela coberta.
  useEffect(() => {
    if (fase === "parado") return;
    const t = setTimeout(() => {
      document.documentElement.classList.remove("abrindo");
      window.dispatchEvent(new Event("hub:revelado"));
      setFase("parado");
      rodando.current = false;
    }, 9000);
    return () => clearTimeout(t);
  }, [fase]);

  return (
    <Ctx.Provider value={{ iniciar }}>
      {children}
      {fase !== "parado" && (
        <div className={`abertura abertura-${fase}`} aria-live="polite"
          style={{ "--ox": `${origem.x}%`, "--oy": `${origem.y}%` } as CSSProperties}>
          <div className="abertura-luz" />
          <div className="abertura-aneis" aria-hidden>
            <span /><span /><span />
          </div>
          <div className="abertura-conteudo">
            <Image src="/logo-smg.png" alt="SMG & Co." width={200} height={139} priority className="abertura-logo" />
            <div className="abertura-fio" />
            <p className="abertura-sobre">Bem-vindo de volta</p>
            <p className="abertura-nome font-display"><em className="texto-dourado pr-2">{nome}</em></p>
            <div className="abertura-progresso"><span /></div>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

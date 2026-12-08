"use client";

import { useEffect, useRef } from "react";
import { brl } from "@/lib/formato";

/**
 * Valor em reais que "conta" de zero até o número certo ao aparecer.
 * O servidor já manda o valor final; a animação só roda no navegador
 * (e é pulada para quem pediu menos movimento no sistema).
 */
export function Contador({ valor, duracao = 1400, atraso = 150, formato = "brl" }: {
  valor: number; duracao?: number; atraso?: number; formato?: "brl" | "inteiro";
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const fmt = (v: number) => (formato === "brl" ? brl(v) : Math.round(v).toLocaleString("pt-BR"));

  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let quadro = 0;
    let inicio = performance.now() + atraso;
    const passo = (agora: number) => {
      const t = Math.min(1, Math.max(0, (agora - inicio) / duracao));
      const e = 1 - Math.pow(1 - t, 4); // desacelera no fim
      el.textContent = fmt(valor * e);
      if (t < 1) quadro = requestAnimationFrame(passo);
    };
    // Logo depois do login, espera a cortina da abertura subir para começar a contar.
    const comecar = () => { inicio = performance.now() + atraso; quadro = requestAnimationFrame(passo); };
    const segurando = document.documentElement.classList.contains("abrindo");
    if (segurando) {
      el.textContent = fmt(0);
      window.addEventListener("hub:revelado", comecar, { once: true });
    } else comecar();
    return () => {
      window.removeEventListener("hub:revelado", comecar);
      cancelAnimationFrame(quadro);
      el.textContent = fmt(valor);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor, duracao, atraso, formato]);

  return <span ref={ref} className="tabular-nums">{fmt(valor)}</span>;
}

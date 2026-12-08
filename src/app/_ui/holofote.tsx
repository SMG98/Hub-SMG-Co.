"use client";

import { useEffect } from "react";

/**
 * Faz a borda e o brilho dos cartões (.cartao) seguirem o mouse.
 * Um único ouvinte para a página toda; só atualiza o cartão debaixo do cursor.
 */
export function Holofote() {
  useEffect(() => {
    let quadro = 0;
    const mover = (e: PointerEvent) => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(() => {
        const alvo = (e.target as Element | null)?.closest?.(".cartao") as HTMLElement | null;
        if (!alvo) return;
        const r = alvo.getBoundingClientRect();
        alvo.style.setProperty("--mx", `${e.clientX - r.left}px`);
        alvo.style.setProperty("--my", `${e.clientY - r.top}px`);
      });
    };
    document.addEventListener("pointermove", mover, { passive: true });
    return () => {
      document.removeEventListener("pointermove", mover);
      cancelAnimationFrame(quadro);
    };
  }, []);
  return null;
}

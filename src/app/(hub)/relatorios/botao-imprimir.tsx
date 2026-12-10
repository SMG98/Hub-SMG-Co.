"use client";

/** Abre a janela de impressão do navegador (dá para "Salvar como PDF"). */
export function BotaoImprimir() {
  return (
    <button type="button" onClick={() => window.print()} className="btn-contorno nao-imprimir h-12 px-5 text-sm">
      Salvar em PDF / imprimir
    </button>
  );
}

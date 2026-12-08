"use client";

import { usePathname } from "next/navigation";
import { ViewTransition, type ReactNode } from "react";

/**
 * Transição animada entre as páginas do HUB: a página antiga sai rápido e a
 * nova entra deslizando (para a frente ou para trás, conforme o menu).
 */
export function TransicaoPagina({ children }: { children: ReactNode }) {
  const path = usePathname();
  return (
    <ViewTransition key={path} default="none"
      enter={{ "nav-frente": "pagina-frente", "nav-volta": "pagina-volta", default: "pagina-entra" }}
      exit={{ "nav-frente": "pagina-frente", "nav-volta": "pagina-volta", default: "pagina-sai" }}>
      <div>{children}</div>
    </ViewTransition>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ViewTransition, type CSSProperties } from "react";
import { IconeAperto, IconeCadastros, IconeFornecedores, IconeInicio, IconeLancamentos, IconeMeses, IconeRelatorio, IconeVendas } from "../../_ui/icones";

export const ITENS = [
  { href: "/", rotulo: "Início", Icone: IconeInicio },
  { href: "/lancamentos", rotulo: "Lançamentos", Icone: IconeLancamentos },
  { href: "/meses", rotulo: "Mês a mês", Icone: IconeMeses },
  { href: "/relatorios", rotulo: "Relatórios", Icone: IconeRelatorio },
  { href: "/fornecedores", rotulo: "Fornecedores", Icone: IconeFornecedores },
  { href: "/cadastros", rotulo: "Cadastros", Icone: IconeCadastros },
  { href: "/mercado-livre", rotulo: "Mercado Livre", Icone: IconeAperto },
  { href: "/shopee", rotulo: "Shopee", Icone: IconeVendas },
];

const ativoEm = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

/**
 * Menu principal. A pílula do item ativo desliza até o novo item, e a página
 * entra pela direita ou pela esquerda conforme o item fica abaixo ou acima do atual.
 */
export function Navegacao({ horizontal = false }: { horizontal?: boolean }) {
  const path = usePathname();
  const atual = ITENS.findIndex((i) => ativoEm(path, i.href));
  return (
    <nav className={horizontal ? "flex gap-1 overflow-x-auto" : "space-y-0.5"}>
      {ITENS.map(({ href, rotulo, Icone }, idx) => {
        const ativo = idx === atual;
        const direcao = idx > atual ? "nav-frente" : "nav-volta";
        return (
          <Link key={href} href={href} aria-current={ativo ? "page" : undefined}
            transitionTypes={ativo ? undefined : [direcao]}
            className={`nav-item isolate ${horizontal ? "py-2!" : "entra"}`}
            style={{ "--i": 3 + idx } as CSSProperties}>
            <span className="fundo-hover" />
            {ativo && (
              <ViewTransition name={horizontal ? "nav-pilula-h" : "nav-pilula"} share="nav-pilula">
                <span className="nav-pilula" />
              </ViewTransition>
            )}
            <Icone className="icone shrink-0" />
            {rotulo}
          </Link>
        );
      })}
    </nav>
  );
}

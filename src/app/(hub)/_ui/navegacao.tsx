"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITENS = [
  { href: "/", rotulo: "Início" },
  { href: "/lancamentos", rotulo: "Lançamentos" },
  { href: "/meses", rotulo: "Mês a mês" },
  { href: "/cadastros", rotulo: "Cadastros" },
];

export function Navegacao() {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto">
      {ITENS.map((i) => {
        const ativo = i.href === "/" ? path === "/" : path.startsWith(i.href);
        return (
          <Link key={i.href} href={i.href} aria-current={ativo ? "page" : undefined}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm transition ${
              ativo ? "bg-creme text-marinho font-medium" : "text-nevoa hover:bg-marinho-claro hover:text-creme"}`}>
            {i.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}

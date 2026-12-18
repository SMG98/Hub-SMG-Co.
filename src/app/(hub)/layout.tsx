import Image from "next/image";
import { Suspense } from "react";
import { usuarioAtual } from "@/lib/auth/sessao";
import { lojaAtual } from "@/modules/financeiro/consultas";
import { sair } from "../login/actions";
import { IconeEstoque, IconeFornecedores, IconeLoja, IconeSair, IconeVendas } from "../_ui/icones";
import { Jarvis } from "./_ui/jarvis";
import { Navegacao } from "./_ui/navegacao";
import { TransicaoPagina } from "./_ui/transicao";
import { TrocarSenha } from "./_ui/trocar-senha";

const PAPEL: Record<string, string> = { proprietario: "Proprietário", admin: "Administrador", operador: "Operador" };

const iniciais = (nome: string) =>
  nome.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");

/** Loja que o HUB está mostrando. */
async function CartaoLoja() {
  const loja = await lojaAtual();
  if (!loja) return null;
  return (
    <div className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
      <span className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-champanhe/25 to-champanhe/5 text-champanhe ring-1 ring-champanhe/25">
        <IconeLoja tamanho={16} />
      </span>
      <div className="min-w-0 leading-tight">
        <p className="text-[10px] uppercase tracking-[0.2em] text-nevoa/50">Loja</p>
        <p className="truncate text-sm font-medium">{loja.nome}</p>
      </div>
      <span className="pulso ml-auto size-1.5 shrink-0 rounded-full bg-champanhe" title="Loja ativa" />
    </div>
  );
}

/** Nome, papel, trocar senha e sair. Lê a sessão, por isso fica dentro de <Suspense>. */
async function MenuUsuario({ compacto = false }: { compacto?: boolean }) {
  const usuario = await usuarioAtual();
  return (
    <div className="flex items-center gap-3">
      <span className="relative flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-champanhe-claro to-champanhe-escuro text-xs font-semibold text-abismo shadow-[0_0_0_3px_rgba(216,189,138,0.15)]">
        {iniciais(usuario.nome)}
      </span>
      {!compacto && (
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-sm font-medium">{usuario.nome}</p>
          <p className="text-xs text-nevoa/60">{PAPEL[usuario.papel] ?? usuario.papel}</p>
        </div>
      )}
      <TrocarSenha />
      <form action={sair}>
        <button title="Sair" aria-label="Sair"
          className="group/sair flex size-9 items-center justify-center overflow-hidden rounded-lg text-nevoa/70 transition hover:bg-negativo/10 hover:text-negativo">
          <IconeSair tamanho={17} className="transition-transform duration-300 group-hover/sair:translate-x-0.5" />
        </button>
      </form>
    </div>
  );
}

/** Jarvis já sabendo o primeiro nome de quem está logado (para cumprimentar). */
async function JarvisDoUsuario() {
  const usuario = await usuarioAtual();
  return <Jarvis nome={usuario.nome.split(" ")[0] ?? ""} />;
}

const EM_BREVE = [
  { rotulo: "Estoque", Icone: IconeEstoque },
  { rotulo: "Vendas", Icone: IconeVendas },
  { rotulo: "Fornecedores", Icone: IconeFornecedores },
];

function Marca() {
  return (
    <div className="flex items-center gap-3">
      <Image src="/logo-smg.png" alt="SMG & Co." width={70} height={49} priority />
      <span className="h-6 w-px bg-white/10" />
      <span className="text-[10px] font-medium uppercase tracking-[0.45em] text-champanhe">Hub</span>
    </div>
  );
}

export default function HubLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen">
      {/* Barra lateral (computador) */}
      <aside className="sticky top-0 hidden h-screen w-[268px] shrink-0 flex-col border-r border-white/[0.06] bg-abismo/40 px-5 pb-5 pt-7 backdrop-blur-xl lg:flex">
        <div className="entra px-2"><Marca /></div>

        <div className="entra mt-8" style={{ "--i": 1 } as React.CSSProperties}>
          <Suspense fallback={<div className="esqueleto h-[54px] rounded-xl!" />}>
            <CartaoLoja />
          </Suspense>
        </div>

        <p className="entra mb-2 mt-8 px-3 text-[10px] font-medium uppercase tracking-[0.25em] text-nevoa/40"
          style={{ "--i": 2 } as React.CSSProperties}>Financeiro</p>
        <Navegacao />

        <p className="entra mb-2 mt-8 px-3 text-[10px] font-medium uppercase tracking-[0.25em] text-nevoa/40"
          style={{ "--i": 9 } as React.CSSProperties}>Em breve</p>
        <ul className="space-y-0.5">
          {EM_BREVE.map(({ rotulo, Icone }, i) => (
            <li key={rotulo} className="entra flex cursor-not-allowed items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm text-nevoa/35"
              style={{ "--i": 10 + i } as React.CSSProperties} title="Módulo previsto para as próximas etapas">
              <Icone className="shrink-0" />
              {rotulo}
              <span className="ml-auto rounded-full border border-white/[0.06] px-2 py-0.5 text-[9px] uppercase tracking-wider">breve</span>
            </li>
          ))}
        </ul>

        <div className="entra mt-auto border-t border-white/[0.06] pt-5" style={{ "--i": 13 } as React.CSSProperties}>
          <Suspense fallback={<div className="esqueleto h-9 rounded-xl!" />}>
            <MenuUsuario />
          </Suspense>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topo (celular e tablet) */}
        <header className="sticky top-0 z-20 border-b border-white/[0.06] bg-abismo/70 backdrop-blur-xl lg:hidden">
          <div className="flex items-center justify-between px-5 py-3">
            <Marca />
            <Suspense fallback={<div className="h-9" />}>
              <MenuUsuario compacto />
            </Suspense>
          </div>
          <div className="px-3 pb-2"><Navegacao horizontal /></div>
        </header>

        <main className="flex-1 px-5 py-8 sm:px-8 lg:px-12 lg:py-12">
          <TransicaoPagina>{children}</TransicaoPagina>
        </main>

        <footer className="px-5 pb-6 text-[11px] tracking-wide text-nevoa/30 sm:px-8 lg:px-12">
          SMG &amp; Co. · HUB operacional e financeiro
        </footer>
      </div>

      {/* Assessor de voz, presente em todas as telas */}
      <Suspense fallback={null}>
        <JarvisDoUsuario />
      </Suspense>
    </div>
  );
}

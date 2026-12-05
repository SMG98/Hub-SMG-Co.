import Image from "next/image";
import { Suspense } from "react";
import { usuarioAtual } from "@/lib/auth/sessao";
import { sair } from "../login/actions";

const PAPEL: Record<string, string> = { proprietario: "Proprietário", admin: "Administrador", operador: "Operador" };

/** Nome, papel e botão de sair. Lê a sessão, por isso fica dentro de <Suspense>. */
async function MenuUsuario() {
  const usuario = await usuarioAtual();
  return (
    <div className="flex items-center gap-4">
      <div className="text-right leading-tight">
        <p className="text-sm font-medium">{usuario.nome}</p>
        <p className="text-xs text-nevoa/70">{PAPEL[usuario.papel] ?? usuario.papel}</p>
      </div>
      <form action={sair}>
        <button className="rounded-lg border border-marinho-borda px-3 py-1.5 text-sm text-nevoa transition hover:border-nevoa hover:text-creme">
          Sair
        </button>
      </form>
    </div>
  );
}

export default function HubLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="relative flex min-h-screen flex-col">
      {/* Logo da SMG & Co. como fundo do HUB */}
      <Image src="/logo-smg.png" alt="" fill aria-hidden
        className="pointer-events-none fixed! select-none object-contain p-[10vmin] opacity-[0.06]" />

      <header className="relative z-10 flex items-center justify-between border-b border-marinho-borda px-6 py-3">
        <div className="flex items-center gap-3">
          <Image src="/logo-smg.png" alt="SMG & Co." width={64} height={45} />
          <span className="text-xs uppercase tracking-[0.3em] text-nevoa">HUB</span>
        </div>
        <Suspense fallback={<div className="h-9" />}>
          <MenuUsuario />
        </Suspense>
      </header>

      <main className="relative z-10 flex-1 px-6 py-8">{children}</main>
    </div>
  );
}

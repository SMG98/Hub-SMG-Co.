import Image from "next/image";
import { FormularioLogin } from "./formulario";

export const metadata = { title: "Entrar · HUB SMG & Co." };

export default function Login() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-6 py-12">
      {/* Logo de fundo */}
      <Image src="/logo-smg.png" alt="" fill priority aria-hidden
        className="pointer-events-none select-none object-contain opacity-[0.07] scale-110" />

      <div className="relative w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <Image src="/logo-smg.png" alt="SMG & Co." width={220} height={153} priority />
          <p className="mt-2 text-xs uppercase tracking-[0.3em] text-nevoa">HUB</p>
        </div>

        <div className="rounded-2xl border border-marinho-borda bg-marinho-claro/80 p-7 shadow-2xl backdrop-blur">
          <h1 className="text-lg font-semibold">Entrar</h1>
          <p className="mb-6 mt-1 text-sm text-nevoa/80">Acesso restrito à equipe SMG &amp; Co.</p>
          <FormularioLogin />
        </div>

        <p className="mt-8 text-center text-xs text-nevoa/50">Proprietário: Stevam Gonçalves</p>
      </div>
    </main>
  );
}

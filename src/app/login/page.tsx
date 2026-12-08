import Image from "next/image";
import { FormularioLogin } from "./formulario";

export const metadata = { title: "Entrar · HUB SMG & Co." };

const MODULOS = ["Financeiro", "Estoque", "Vendas", "Fornecedores"];

export default function Login() {
  return (
    <main className="grid min-h-screen lg:grid-cols-[1.15fr_1fr]">
      {/* Lado da marca */}
      <section className="relative hidden overflow-hidden border-r border-white/[0.06] lg:flex lg:flex-col lg:justify-between lg:p-14">
        {/* Anéis girando atrás */}
        <div className="pointer-events-none absolute -right-[18vw] top-1/2 aspect-square w-[62vw] -translate-y-1/2" aria-hidden>
          <svg viewBox="0 0 200 200" className="orbita absolute inset-0 size-full text-champanhe/20">
            <circle cx="100" cy="100" r="98" fill="none" stroke="currentColor" strokeWidth="0.25" />
            <circle cx="100" cy="100" r="98" fill="none" stroke="currentColor" strokeWidth="0.8" strokeDasharray="1 7" />
            <circle cx="100" cy="2" r="1.4" fill="#d8bd8a" />
          </svg>
          <svg viewBox="0 0 200 200" className="orbita-reversa absolute inset-[12%] text-nevoa/15">
            <circle cx="100" cy="100" r="98" fill="none" stroke="currentColor" strokeWidth="0.3" />
            <circle cx="198" cy="100" r="1.6" fill="#c4cbd0" />
          </svg>
          <svg viewBox="0 0 200 200" className="orbita absolute inset-[26%] text-champanhe/25">
            <circle cx="100" cy="100" r="98" fill="none" stroke="currentColor" strokeWidth="0.35" strokeDasharray="30 12" />
          </svg>
          <div className="absolute inset-[38%] rounded-full bg-champanhe/10 blur-3xl" />
        </div>

        <div className="entra relative flex items-center gap-3">
          <Image src="/logo-smg.png" alt="SMG & Co." width={92} height={64} priority />
          <span className="h-7 w-px bg-white/10" />
          <span className="text-[11px] font-medium uppercase tracking-[0.45em] text-champanhe">Hub</span>
        </div>

        <div className="relative max-w-xl">
          <p className="entra mb-6 flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.35em] text-champanhe" style={{ "--i": 1 } as React.CSSProperties}>
            <span className="h-px w-8 bg-champanhe/60" />Sistema interno
          </p>
          <h1 className="font-display text-6xl leading-[1.02] tracking-tight xl:text-7xl">
            <span className="block overflow-hidden pb-1"><span className="titulo-revela">O centro de comando</span></span>
            <span className="block overflow-hidden pb-2"><span className="titulo-revela" style={{ animationDelay: "120ms" }}>da <em className="texto-dourado pr-2">SMG &amp; Co.</em></span></span>
          </h1>
          <p className="entra mt-8 max-w-md text-base leading-relaxed text-nevoa/70" style={{ "--i": 4 } as React.CSSProperties}>
            Operacional e financeiro de todas as lojas em um só lugar, com os números de cada mês sempre à mão.
          </p>
        </div>

        <ul className="relative flex flex-wrap gap-2">
          {MODULOS.map((m, i) => (
            <li key={m} className="entra rounded-full border border-white/[0.08] bg-white/[0.02] px-4 py-1.5 text-xs tracking-wide text-nevoa/70 backdrop-blur"
              style={{ "--i": 6 + i } as React.CSSProperties}>{m}</li>
          ))}
        </ul>
      </section>

      {/* Lado do formulário */}
      <section className="relative flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-[400px]">
          <div className="entra mb-10 flex flex-col items-center lg:hidden">
            <Image src="/logo-smg.png" alt="SMG & Co." width={180} height={125} priority />
            <p className="mt-2 text-[11px] uppercase tracking-[0.45em] text-champanhe">Hub</p>
          </div>

          <div className="cartao entra p-9" style={{ "--i": 2 } as React.CSSProperties}>
            <p className="text-[11px] font-medium uppercase tracking-[0.3em] text-champanhe">Bem-vindo de volta</p>
            <h2 className="mt-3 font-display text-4xl tracking-tight">Entrar no HUB</h2>
            <p className="mb-8 mt-2 text-sm text-nevoa/60">Acesso restrito à equipe SMG &amp; Co.</p>
            <FormularioLogin />
          </div>

          <p className="entra mt-8 text-center text-xs tracking-wide text-nevoa/35" style={{ "--i": 5 } as React.CSSProperties}>
            Proprietário: Stevam Gonçalves
          </p>
        </div>
      </section>
    </main>
  );
}

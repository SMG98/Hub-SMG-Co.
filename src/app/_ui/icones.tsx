import type { SVGProps } from "react";

/** Ícones de traço fino (estilo Lucide), desenhados à mão para não depender de pacote. */
type P = SVGProps<SVGSVGElement> & { tamanho?: number };

function Base({ tamanho = 18, children, ...p }: P & { children: React.ReactNode }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...p}>
      {children}
    </svg>
  );
}

export const IconeInicio = (p: P) => <Base {...p}><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" /></Base>;
export const IconeLancamentos = (p: P) => <Base {...p}><path d="M7 4h10" /><path d="M4 9h16" /><path d="M4 14h16" /><path d="M4 19h10" /><path d="m18 17 2 2-2 2" /></Base>;
export const IconeMeses = (p: P) => <Base {...p}><path d="M3 3v18h18" /><path d="M7 16v-4" /><path d="M11 16V8" /><path d="M15 16v-6" /><path d="M19 16V5" /></Base>;
export const IconeCadastros = (p: P) => <Base {...p}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></Base>;
export const IconeRelatorio = (p: P) => <Base {...p}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" /><path d="M14 3v5h5" /><path d="M9 17v-3" /><path d="M12 17v-6" /><path d="M15 17v-2" /></Base>;
export const IconeEstoque = (p: P) => <Base {...p}><path d="m21 8-9-5-9 5 9 5 9-5Z" /><path d="M3 8v8l9 5 9-5V8" /><path d="M12 13v8" /></Base>;
export const IconeVendas = (p: P) => <Base {...p}><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" /><path d="M3 6h18" /><path d="M16 10a4 4 0 0 1-8 0" /></Base>;
export const IconeFornecedores = (p: P) => <Base {...p}><path d="M10 17h4V5H2v12h3" /><path d="M20 17h2v-3.34a4 4 0 0 0-1.17-2.83L19 9h-5" /><path d="M14 17h1" /><circle cx="7.5" cy="17.5" r="2.5" /><circle cx="17.5" cy="17.5" r="2.5" /></Base>;
export const IconeSair = (p: P) => <Base {...p}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5" /><path d="M21 12H9" /></Base>;
export const IconeSeta = (p: P) => <Base {...p}><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></Base>;
export const IconeChevronEsq = (p: P) => <Base {...p}><path d="m15 18-6-6 6-6" /></Base>;
export const IconeChevronDir = (p: P) => <Base {...p}><path d="m9 18 6-6-6-6" /></Base>;
export const IconeLoja = (p: P) => <Base {...p}><path d="M3 9 4.5 4h15L21 9" /><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" /><path d="M5 12v8h14v-8" /><path d="M10 20v-5h4v5" /></Base>;
export const IconeFiltro = (p: P) => <Base {...p}><path d="M3 5h18" /><path d="M6 12h12" /><path d="M10 19h4" /></Base>;
export const IconeBusca = (p: P) => <Base {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></Base>;
export const IconeX = (p: P) => <Base {...p}><path d="M18 6 6 18" /><path d="m6 6 12 12" /></Base>;
export const IconeMais = (p: P) => <Base {...p}><path d="M12 5v14" /><path d="M5 12h14" /></Base>;
export const IconeChevronBaixo = (p: P) => <Base {...p}><path d="m6 9 6 6 6-6" /></Base>;
export const IconeTendencia = (p: P) => <Base {...p}><path d="m22 7-8.5 8.5-5-5L2 17" /><path d="M16 7h6v6" /></Base>;
export const IconeSaida = (p: P) => <Base {...p}><path d="M7 7h10v10" /><path d="M7 17 17 7" /></Base>;
export const IconeBalanca = (p: P) => <Base {...p}><path d="M12 3v18" /><path d="M5 21h14" /><path d="M3 7h18" /><path d="m6 7-3 7a3 3 0 0 0 6 0Z" /><path d="m18 7-3 7a3 3 0 0 0 6 0Z" /></Base>;
export const IconeRelogio = (p: P) => <Base {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Base>;
export const IconeLista = (p: P) => <Base {...p}><path d="M9 6h11" /><path d="M9 12h11" /><path d="M9 18h11" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></Base>;
export const IconeCarteira = (p: P) => <Base {...p}><path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3" /><path d="M21 9h-5a3 3 0 0 0 0 6h5Z" /></Base>;
export const IconeCartao = (p: P) => <Base {...p}><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /></Base>;
export const IconeEtiqueta = (p: P) => <Base {...p}><path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4Z" /><circle cx="7.5" cy="7.5" r="1" /></Base>;
export const IconeCanal = (p: P) => <Base {...p}><circle cx="12" cy="12" r="2" /><path d="M16.2 7.8a6 6 0 0 1 0 8.4" /><path d="M7.8 16.2a6 6 0 0 1 0-8.4" /><path d="M19.1 4.9a10 10 0 0 1 0 14.2" /><path d="M4.9 19.1a10 10 0 0 1 0-14.2" /></Base>;
export const IconeRepetir = (p: P) => <Base {...p}><path d="m17 2 4 4-4 4" /><path d="M3 11v-1a4 4 0 0 1 4-4h14" /><path d="m7 22-4-4 4-4" /><path d="M21 13v1a4 4 0 0 1-4 4H3" /></Base>;
export const IconeCaixa = (p: P) => <Base {...p}><path d="M20.5 7.3 12 3 3.5 7.3v9.4L12 21l8.5-4.3Z" /><path d="m3.5 7.3 8.5 4.4 8.5-4.4" /><path d="M12 21v-9.3" /></Base>;
export const IconeAperto = (p: P) => <Base {...p}><path d="m11 17 2 2a1 1 0 1 0 3-3" /><path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4" /><path d="m21 3 1 11h-2" /><path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3" /><path d="M3 4h8" /></Base>;
export const IconeRaio = (p: P) => <Base {...p}><path d="M13 2 3 14h9l-1 8 10-12h-9Z" /></Base>;
export const IconeAtualizar = (p: P) => <Base {...p}><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" /><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" /><path d="M21 3v5h-5" /><path d="M3 21v-5h5" /></Base>;
export const IconeCopiar = (p: P) => <Base {...p}><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" /></Base>;
export const IconeCheck = (p: P) => <Base {...p}><path d="m5 12 5 5 9-10" /></Base>;
export const IconeChave = (p: P) => <Base {...p}><circle cx="7.5" cy="15.5" r="4.5" /><path d="m10.7 12.3 9.8-9.8" /><path d="m17 6 3 3" /><path d="m14.5 8.5 2 2" /></Base>;
export const IconeLapis = (p: P) => <Base {...p}><path d="M17 3a2.8 2.8 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5Z" /><path d="m15 5 4 4" /></Base>;

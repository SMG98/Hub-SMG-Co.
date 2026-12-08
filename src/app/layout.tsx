import type { Metadata } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import { AberturaProvider } from "./_ui/abertura";
import { Fundo } from "./_ui/fundo";
import { Holofote } from "./_ui/holofote";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

/** Serifada de títulos: dá o tom editorial/premium. */
const serifada = Instrument_Serif({
  variable: "--font-display-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "HUB SMG & Co.",
  description: "Operacional e financeiro da SMG & Co.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} ${serifada.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <Fundo />
        <Holofote />
        <AberturaProvider>
          <div className="relative z-10 min-h-screen">{children}</div>
        </AberturaProvider>
      </body>
    </html>
  );
}

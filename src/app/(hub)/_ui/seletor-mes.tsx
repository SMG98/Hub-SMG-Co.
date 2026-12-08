"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { mesCurto, nomeMes, nomeMesTitulo } from "@/lib/formato";
import { IconeChevronDir, IconeChevronEsq } from "../../_ui/icones";

/** Escolha do mês: setas para o anterior/seguinte e lista com todos os meses com dados. */
export function SeletorMes({ meses, atual, base }: { meses: string[]; atual: string; base: string }) {
  const router = useRouter();
  const i = meses.indexOf(atual); // meses vêm do mais recente ao mais antigo
  const anterior = meses[i + 1];
  const seguinte = i > 0 ? meses[i - 1] : undefined;
  return (
    <div className="flex items-center gap-2 rounded-2xl border border-white/[0.06] bg-abismo/40 p-1.5 backdrop-blur">
      {anterior
        ? <Link href={`${base}?mes=${anterior}`} className="btn-seta" data-dir="ant" aria-label={`Ir para ${nomeMes(anterior)}`}><IconeChevronEsq /></Link>
        : <span className="btn-seta pointer-events-none opacity-30"><IconeChevronEsq /></span>}
      <select value={atual} onChange={(e) => router.push(`${base}?mes=${e.target.value}`)}
        aria-label="Mês" className="campo h-10 min-w-48 cursor-pointer border-transparent! bg-transparent! px-4 text-sm font-medium">
        {meses.map((m) => <option key={m} value={m}>{nomeMesTitulo(m)}</option>)}
      </select>
      {seguinte
        ? <Link href={`${base}?mes=${seguinte}`} className="btn-seta" data-dir="seg" aria-label={`Ir para ${mesCurto(seguinte)}`}><IconeChevronDir /></Link>
        : <span className="btn-seta pointer-events-none opacity-30"><IconeChevronDir /></span>}
    </div>
  );
}

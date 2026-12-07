"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { mesCurto, nomeMes, nomeMesTitulo } from "@/lib/formato";

/** Escolha do mês: setas para o anterior/seguinte e lista com todos os meses com dados. */
export function SeletorMes({ meses, atual, base }: { meses: string[]; atual: string; base: string }) {
  const router = useRouter();
  const i = meses.indexOf(atual); // meses vêm do mais recente ao mais antigo
  const anterior = meses[i + 1];
  const seguinte = i > 0 ? meses[i - 1] : undefined;
  const seta = "flex size-9 items-center justify-center rounded-lg border border-marinho-borda text-nevoa transition hover:border-nevoa hover:text-creme";
  return (
    <div className="flex items-center gap-2">
      {anterior
        ? <Link href={`${base}?mes=${anterior}`} className={seta} aria-label={`Ir para ${nomeMes(anterior)}`}>‹</Link>
        : <span className={`${seta} opacity-30`}>‹</span>}
      <select value={atual} onChange={(e) => router.push(`${base}?mes=${e.target.value}`)}
        aria-label="Mês"
        className="h-9 rounded-lg border border-marinho-borda bg-marinho-claro px-3 text-sm text-creme outline-none focus:border-nevoa">
        {meses.map((m) => <option key={m} value={m}>{nomeMesTitulo(m)}</option>)}
      </select>
      {seguinte
        ? <Link href={`${base}?mes=${seguinte}`} className={seta} aria-label={`Ir para ${mesCurto(seguinte)}`}>›</Link>
        : <span className={`${seta} opacity-30`}>›</span>}
    </div>
  );
}

/** Formatação em português do Brasil (dinheiro, datas, meses). */

const brlFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const brlCurto = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });

/** R$ 1.234,56 */
export const brl = (v: number) => brlFmt.format(v);

/** R$ 12,3 mil (para eixos de gráfico). */
export const brlCompacto = (v: number) => `R$ ${brlCurto.format(v)}`;

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** "2026-07" → "julho de 2026" */
export function nomeMes(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  return `${MESES[m - 1]} de ${a}`;
}

/** "2026-07" → "jul/26" */
export function mesCurto(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  return `${MESES[m - 1].slice(0, 3)}/${String(a).slice(2)}`;
}

/** "2026-07-15" → "15/07/2026" */
export function dataBR(d: string) {
  const [a, m, dia] = d.split("-");
  return `${dia}/${m}/${a}`;
}

/** Mês anterior a "AAAA-MM". */
export function mesAnterior(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
}

/** Aceita só "AAAA-MM". */
export const mesValido = (v: unknown): v is string => typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);

/** "2026-07" → "Julho de 2026" */
export const nomeMesTitulo = (mes: string) => nomeMes(mes).replace(/^./, (c) => c.toUpperCase());

/** "1.234,56", "1234,56", "1234.56" ou "R$ 1.234" → 1234.56 (null se não for número). */
export function lerValorBR(bruto: string): number | null {
  let t = bruto.replace(/[R$\s]/g, "");
  if (!t) return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  return Number(t);
}

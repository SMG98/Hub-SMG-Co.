"use server";

import { refresh } from "next/cache";
import { usuarioAtual } from "@/lib/auth/sessao";
import { lojaAtual, opcoesDeFiltro } from "@/modules/financeiro/consultas";
import { criarLancamento, MesFechadoError, registrarLancamento } from "@/modules/financeiro/lancamentos";
import { dadosParaLancar, hojeBR } from "@/modules/financeiro/recorrencias";

export type EstadoLancamento = {
  erro?: string;
  /** Muda a cada lançamento salvo (o formulário usa para fechar/limpar). */
  salvos?: number;
  /** Texto do aviso "Lançamento salvo". */
  resumo?: string;
  /** A pessoa clicou em "Salvar e lançar outro". */
  outro?: boolean;
};

/** "1.234,56", "1234,56", "1234.56" ou "R$ 1.234" → 1234.56. */
function lerValor(bruto: string): number | null {
  let t = bruto.replace(/[R$\s]/g, "");
  if (!t) return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  return Number(t);
}

const dataValida = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T12:00:00Z`));

export async function salvarLancamento(anterior: EstadoLancamento, form: FormData): Promise<EstadoLancamento> {
  await usuarioAtual();
  const loja = await lojaAtual();
  if (!loja) return { ...anterior, erro: "Nenhuma loja cadastrada." };

  const txt = (k: string, max = 200) => String(form.get(k) ?? "").trim().slice(0, max);
  const tipo = txt("tipo") === "entrada" ? "entrada" : "saida";
  const data = txt("data");
  const valor = lerValor(txt("valor", 30));
  const erro = (m: string) => ({ ...anterior, erro: m });

  if (!dataValida(data)) return erro("Escolha a data do lançamento.");
  if (valor === null || valor <= 0) return erro("Digite o valor, por exemplo 1.250,90.");
  if (valor >= 1e12) return erro("Esse valor é grande demais. Confira os números.");

  // Só aceita cadastros que valem para esta loja.
  const op = await opcoesDeFiltro(loja.id);
  const escolha = (k: string, lista: { id: string }[]) => {
    const v = txt(k, 40);
    return lista.some((x) => x.id === v) ? v : null;
  };
  const categoriaId = tipo === "saida" ? escolha("categoria", op.categorias) : null;
  const canalId = tipo === "entrada" ? escolha("canal", op.canais) : null;
  if (tipo === "saida" && !categoriaId) return erro("Escolha a categoria da saída.");
  if (tipo === "entrada" && !canalId) return erro("Escolha o canal de onde veio a entrada.");

  const competencia = txt("competencia", 7);
  const inteiro = (k: string) => {
    const n = Number(txt(k, 9));
    return txt(k) && Number.isInteger(n) && n >= 0 ? n : null;
  };
  const amostra = lerValor(txt("amostraValor", 30));
  const refs = txt("refs", 300).split(/[,;\n]/).map((r) => r.trim().toUpperCase()).filter(Boolean).slice(0, 20);

  try {
    await registrarLancamento(
      {
        lojaId: loja.id,
        tipo,
        data,
        valor: valor.toFixed(2),
        descricao: txt("descricao") || null,
        categoriaId,
        canalId,
        contaId: escolha("conta", op.contas),
        meioId: escolha("meio", op.meios),
        status: txt("status") === "pendente" ? "pendente" : "pago",
        competencia: /^\d{4}-(0[1-9]|1[0-2])$/.test(competencia) ? competencia : null,
        pedidos: inteiro("pedidos"),
        pares: inteiro("pares"),
        amostraValor: amostra !== null ? amostra.toFixed(2) : null,
        link: txt("link", 500) || null,
        obs: txt("obs", 1000) || null,
        naoFaturamento: tipo === "entrada" && form.get("naoFaturamento") === "on",
      },
      { fornecedor: txt("fornecedor", 120), refs },
    );
  } catch (e) {
    if (e instanceof MesFechadoError) return erro(e.message);
    console.error(e);
    return erro("Não consegui salvar agora. Tente de novo em alguns segundos.");
  }

  refresh();
  const valorBR = valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  return {
    salvos: (anterior.salvos ?? 0) + 1,
    resumo: `${tipo === "entrada" ? "Entrada" : "Saída"} de ${valorBR} salva.`,
    outro: form.get("depois") === "outro",
  };
}

export type EstadoRecorrente = { erro?: string; ok?: string };

/** Lança o mês de hoje de uma despesa recorrente (vence no futuro = fica "a pagar"). */
export async function lancarRecorrente(_: EstadoRecorrente, form: FormData): Promise<EstadoRecorrente> {
  await usuarioAtual();
  const loja = await lojaAtual();
  if (!loja) return { erro: "Nenhuma loja cadastrada." };
  const dados = await dadosParaLancar(loja.id, String(form.get("id") ?? ""));
  if (!dados) return { erro: "Não achei essa despesa recorrente." };
  const { r, cad, mes } = dados;
  if (r.situacaoHoje !== "falta") return { erro: "Este mês já está lançado." };

  const data = r.vencimentoHoje;
  const descricao = r.tipo === "parcelamento" && r.parcelas
    ? `${r.descricao} (${(r.parcelaAtual ?? 0) + 1}/${r.parcelas})`
    : r.descricao;
  try {
    await criarLancamento({
      lojaId: loja.id, tipo: "saida", data, valor: cad.valor, descricao,
      categoriaId: cad.categoriaId, contaId: cad.contaId, meioId: cad.meioId, fornecedorId: cad.fornecedorId,
      status: data > hojeBR() ? "pendente" : "pago",
      recorrenciaId: cad.id, recorrenciaMes: mes,
    });
  } catch (e) {
    if (e instanceof MesFechadoError) return { erro: e.message };
    console.error(e);
    return { erro: "Não consegui lançar agora. Tente de novo em alguns segundos." };
  }
  refresh();
  return { ok: `${descricao} lançado.` };
}

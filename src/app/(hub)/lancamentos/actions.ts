"use server";

import { refresh } from "next/cache";
import { usuarioAtual } from "@/lib/auth/sessao";
import { lojaAtual, opcoesDeFiltro } from "@/modules/financeiro/consultas";
import {
  buscarLancamento, criarLancamento, darBaixa, editarLancamento, MesFechadoError, registrarLancamento,
} from "@/modules/financeiro/lancamentos";
import { criarRecorrencia, dadosParaLancar, hojeBR, ultimoMesParcela } from "@/modules/financeiro/recorrencias";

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

/** Lê e confere os campos do formulário de lançamento (o mesmo para criar e editar). */
async function lerLancamento(
  lojaId: string, form: FormData, atual?: { tipo: string; categoriaId: string | null; canalId: string | null },
) {
  const txt = (k: string, max = 200) => String(form.get(k) ?? "").trim().slice(0, max);
  const tipo = txt("tipo") === "entrada" ? "entrada" as const : "saida" as const;
  const data = txt("data");
  const valor = lerValor(txt("valor", 30));

  if (!dataValida(data)) return { erro: "Escolha a data do lançamento." };
  if (valor === null || valor <= 0) return { erro: "Digite o valor, por exemplo 1.250,90." };
  if (valor >= 1e12) return { erro: "Esse valor é grande demais. Confira os números." };

  // Só aceita cadastros que valem para esta loja.
  const op = await opcoesDeFiltro(lojaId);
  const escolha = (k: string, lista: { id: string }[]) => {
    const v = txt(k, 40);
    return lista.some((x) => x.id === v) ? v : null;
  };
  const categoriaId = tipo === "saida" ? escolha("categoria", op.categorias) : null;
  const canalId = tipo === "entrada" ? escolha("canal", op.canais) : null;
  // Lançamento antigo que já não tinha categoria/canal pode continuar sem.
  const mesmoTipo = atual?.tipo === tipo;
  if (tipo === "saida" && !categoriaId && !(mesmoTipo && !atual?.categoriaId)) return { erro: "Escolha a categoria da saída." };
  if (tipo === "entrada" && !canalId && !(mesmoTipo && !atual?.canalId)) return { erro: "Escolha o canal de onde veio a entrada." };

  const competencia = txt("competencia", 7);
  if (competencia && !/^\d{4}-(0[1-9]|1[0-2])$/.test(competencia)) return { erro: "Confira o mês de competência." };
  const inteiro = (k: string) => {
    const t = txt(k, 9);
    return t === "" ? null : /^\d+$/.test(t) ? Number(t) : undefined;
  };
  const pedidos = inteiro("pedidos");
  const pares = inteiro("pares");
  if (pedidos === undefined || pares === undefined) return { erro: "Pedidos e pares precisam ser números inteiros." };
  const amostra = lerValor(txt("amostraValor", 30));
  if (amostra === null && txt("amostraValor")) return { erro: "Confira o valor da amostra, por exemplo 89,90." };
  const refs = txt("refs", 300).split(/[,;\n]/).map((r) => r.trim().toUpperCase()).filter(Boolean).slice(0, 20);

  return {
    valor,
    dados: {
      lojaId,
      tipo,
      data,
      valor: valor.toFixed(2),
      descricao: txt("descricao") || null,
      categoriaId,
      canalId,
      contaId: escolha("conta", op.contas),
      meioId: escolha("meio", op.meios),
      status: txt("status") === "pendente" ? "pendente" as const : "pago" as const,
      competencia: competencia || null,
      pedidos,
      pares,
      amostraValor: amostra !== null ? amostra.toFixed(2) : null,
      link: txt("link", 500) || null,
      obs: txt("obs", 1000) || null,
      naoFaturamento: tipo === "entrada" && form.get("naoFaturamento") === "on",
    },
    extras: { fornecedor: txt("fornecedor", 120), refs },
  };
}

const resumoDe = (tipo: "entrada" | "saida", valor: number, feito: string) =>
  `${tipo === "entrada" ? "Entrada" : "Saída"} de ${valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} ${feito}.`;

export async function salvarLancamento(anterior: EstadoLancamento, form: FormData): Promise<EstadoLancamento> {
  await usuarioAtual();
  const loja = await lojaAtual();
  const erro = (m: string) => ({ ...anterior, erro: m });
  if (!loja) return erro("Nenhuma loja cadastrada.");
  const lido = await lerLancamento(loja.id, form);
  if (lido.erro !== undefined) return erro(lido.erro);

  try {
    await registrarLancamento(lido.dados, lido.extras);
  } catch (e) {
    if (e instanceof MesFechadoError) return erro(e.message);
    console.error(e);
    return erro("Não consegui salvar agora. Tente de novo em alguns segundos.");
  }

  refresh();
  return {
    salvos: (anterior.salvos ?? 0) + 1,
    resumo: resumoDe(lido.dados.tipo, lido.valor, "salva"),
    outro: form.get("depois") === "outro",
  };
}

export type EstadoEdicao = { erro?: string; ok?: string };

/** Corrige um lançamento que já existe. */
export async function atualizarLancamento(_: EstadoEdicao, form: FormData): Promise<EstadoEdicao> {
  await usuarioAtual();
  const loja = await lojaAtual();
  if (!loja) return { erro: "Nenhuma loja cadastrada." };
  const id = String(form.get("id") ?? "");
  const naoAchei = { erro: "Não achei esse lançamento. Atualize a página e tente de novo." };
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return naoAchei;

  try {
    const atual = await buscarLancamento(loja.id, id);
    if (!atual) return naoAchei;
    const lido = await lerLancamento(loja.id, form, atual);
    if (lido.erro !== undefined) return { erro: lido.erro };
    if (!(await editarLancamento(id, lido.dados, lido.extras))) return naoAchei;
    refresh();
    return { ok: resumoDe(lido.dados.tipo, lido.valor, "atualizada") };
  } catch (e) {
    if (e instanceof MesFechadoError) return { erro: e.message };
    console.error(e);
    return { erro: "Não consegui salvar agora. Tente de novo em alguns segundos." };
  }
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

export type EstadoNovaRecorrente = { erro?: string; salvos?: number; resumo?: string };

/** Cadastra uma nova despesa recorrente (todo mês) ou parcelada. */
export async function salvarRecorrente(anterior: EstadoNovaRecorrente, form: FormData): Promise<EstadoNovaRecorrente> {
  await usuarioAtual();
  const loja = await lojaAtual();
  if (!loja) return { ...anterior, erro: "Nenhuma loja cadastrada." };
  const txt = (k: string, max = 200) => String(form.get(k) ?? "").trim().slice(0, max);
  const erro = (m: string) => ({ ...anterior, erro: m });

  const descricao = txt("descricao", 120);
  const valor = lerValor(txt("valor", 30));
  const parcelado = txt("tipo") === "parcelamento";
  const dia = Number(txt("dia", 2));
  const inicio = txt("inicio", 7);
  const parcelas = Number(txt("parcelas", 3));

  if (!descricao) return erro("Dê um nome para a despesa, por exemplo Contabilidade.");
  if (valor === null || valor <= 0) return erro(`Digite o valor ${parcelado ? "da parcela" : "por mês"}, por exemplo 149,90.`);
  if (valor >= 1e12) return erro("Esse valor é grande demais. Confira os números.");
  if (!Number.isInteger(dia) || dia < 1 || dia > 31) return erro("Escolha o dia do vencimento (1 a 31).");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(inicio)) return erro("Escolha o mês do primeiro pagamento.");
  if (parcelado && (!Number.isInteger(parcelas) || parcelas < 2 || parcelas > 120)) return erro("Digite em quantas parcelas (2 a 120).");

  const op = await opcoesDeFiltro(loja.id);
  const escolha = (k: string, lista: { id: string }[]) => {
    const v = txt(k, 40);
    return lista.some((x) => x.id === v) ? v : null;
  };
  const categoriaId = escolha("categoria", op.categorias);
  if (!categoriaId) return erro("Escolha a categoria.");

  try {
    await criarRecorrencia({
      lojaId: loja.id,
      tipo: parcelado ? "parcelamento" : "recorrente",
      descricao,
      valor: valor.toFixed(2),
      categoriaId,
      contaId: escolha("conta", op.contas),
      meioId: escolha("meio", op.meios),
      diaVencimento: dia,
      inicio,
      fim: parcelado ? ultimoMesParcela(inicio, parcelas) : null,
      parcelas: parcelado ? parcelas : null,
    });
  } catch (e) {
    console.error(e);
    return erro("Não consegui salvar agora. Tente de novo em alguns segundos.");
  }
  refresh();
  return { salvos: (anterior.salvos ?? 0) + 1, resumo: `${descricao} cadastrada.` };
}

export type EstadoBaixa = { erro?: string; ok?: string };

/** Marca uma conta "a pagar" como paga, na data informada (padrão: hoje). */
export async function pagarConta(_: EstadoBaixa, form: FormData): Promise<EstadoBaixa> {
  await usuarioAtual();
  const loja = await lojaAtual();
  if (!loja) return { erro: "Nenhuma loja cadastrada." };
  const id = String(form.get("id") ?? "");
  const data = String(form.get("data") ?? "").trim() || hojeBR();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { erro: "Não achei essa conta." };
  if (!dataValida(data)) return { erro: "Escolha a data em que foi paga." };
  if (data > hojeBR()) return { erro: "A data do pagamento não pode ser no futuro." };
  try {
    const row = await darBaixa(loja.id, id, data);
    if (!row) return { erro: "Não achei essa conta." };
  } catch (e) {
    if (e instanceof MesFechadoError) return { erro: e.message };
    console.error(e);
    return { erro: "Não consegui dar baixa agora. Tente de novo em alguns segundos." };
  }
  refresh();
  return { ok: "Pago" };
}

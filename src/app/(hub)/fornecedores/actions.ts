"use server";

import { refresh } from "next/cache";
import { usuarioAtual } from "@/lib/auth/sessao";
import { brl, lerValorBR } from "@/lib/formato";
import { lojaAtual, opcoesDeFiltro } from "@/modules/financeiro/consultas";
import {
  categoriaFornecedor, NomeRepetidoError, registrarPagamento, salvarFornecedor,
} from "@/modules/financeiro/fornecedores";
import { MesFechadoError } from "@/modules/financeiro/lancamentos";

const dataValida = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T12:00:00Z`));

export type EstadoPagamento = { erro?: string; salvos?: number; resumo?: string; outro?: boolean };

/** Novo pagamento a fornecedor (à vista ou parcelado). Vira lançamento(s) de saída. */
export async function salvarPagamento(anterior: EstadoPagamento, form: FormData): Promise<EstadoPagamento> {
  await usuarioAtual();
  const loja = await lojaAtual();
  if (!loja) return { ...anterior, erro: "Nenhuma loja cadastrada." };
  const txt = (k: string, max = 200) => String(form.get(k) ?? "").trim().slice(0, max);
  const erro = (m: string) => ({ ...anterior, erro: m });

  const fornecedor = txt("fornecedor", 120);
  const valor = lerValorBR(txt("valor", 30));
  const data = txt("data");
  const parcelas = Number(txt("parcelas", 3) || "1");

  if (!fornecedor) return erro("Escolha o fornecedor (ou digite o nome de um novo).");
  if (valor === null || valor <= 0) return erro("Digite o valor, por exemplo 3.450,00.");
  if (valor >= 1e12) return erro("Esse valor é grande demais. Confira os números.");
  if (!dataValida(data)) return erro("Escolha a data do pagamento.");
  if (!Number.isInteger(parcelas) || parcelas < 1 || parcelas > 36) return erro("Parcelas: de 1 a 36.");
  if (valor / parcelas < 0.01) return erro("O valor é pequeno demais para tantas parcelas.");

  const op = await opcoesDeFiltro(loja.id);
  const escolha = (k: string, lista: { id: string }[]) => {
    const v = txt(k, 40);
    return lista.some((x) => x.id === v) ? v : null;
  };
  const pares = Number(txt("pares", 9));
  const refs = txt("refs", 300).split(/[,;\n]/).map((r) => r.trim().toUpperCase()).filter(Boolean).slice(0, 20);

  try {
    await registrarPagamento({
      lojaId: loja.id,
      fornecedor,
      valor,
      data,
      status: txt("status") === "pendente" ? "pendente" : "pago",
      parcelas,
      intervalo: txt("intervalo") === "30" ? "30" : "mensal",
      categoriaId: escolha("categoria", op.categorias) ?? await categoriaFornecedor(loja.id),
      contaId: escolha("conta", op.contas),
      meioId: escolha("meio", op.meios),
      descricao: txt("descricao") || null,
      pares: txt("pares") && Number.isInteger(pares) && pares >= 0 ? pares : null,
      refs,
      link: txt("link", 500) || null,
      obs: txt("obs", 1000) || null,
    });
  } catch (e) {
    if (e instanceof MesFechadoError) return erro(e.message);
    console.error(e);
    return erro("Não consegui salvar agora. Tente de novo em alguns segundos.");
  }

  refresh();
  const nome = fornecedor.split("|")[0].trim();
  return {
    salvos: (anterior.salvos ?? 0) + 1,
    resumo: parcelas > 1
      ? `${brl(valor)} para ${nome} em ${parcelas}× salvo.`
      : `Pagamento de ${brl(valor)} para ${nome} salvo.`,
    outro: form.get("depois") === "outro",
  };
}

export type EstadoFornecedor = { erro?: string; salvos?: number; resumo?: string };

/** Cria ou edita o cadastro de um fornecedor. */
export async function salvarCadastroFornecedor(anterior: EstadoFornecedor, form: FormData): Promise<EstadoFornecedor> {
  await usuarioAtual();
  const txt = (k: string, max = 200) => String(form.get(k) ?? "").trim().slice(0, max);
  const id = txt("id", 40);
  const nome = txt("nome", 120);
  if (!nome) return { ...anterior, erro: "Digite o nome do fornecedor." };
  if (id && !/^[0-9a-f-]{36}$/i.test(id)) return { ...anterior, erro: "Fornecedor não encontrado." };
  try {
    const row = await salvarFornecedor({
      nome, cidade: txt("cidade", 120), contato: txt("contato", 200), obs: txt("obs", 1000),
      ativo: form.get("temAtivo") ? form.get("ativo") === "on" : true,
    }, id || undefined);
    if (!row) return { ...anterior, erro: "Fornecedor não encontrado." };
  } catch (e) {
    if (e instanceof NomeRepetidoError) return { ...anterior, erro: e.message };
    console.error(e);
    return { ...anterior, erro: "Não consegui salvar agora. Tente de novo em alguns segundos." };
  }
  refresh();
  return { salvos: (anterior.salvos ?? 0) + 1, resumo: id ? `${nome} atualizado.` : `${nome} cadastrado.` };
}

/**
 * Modelo de dados do HUB SMG & Co.
 *
 * Regras gerais:
 * - Tudo que é operacional pertence a uma loja (`loja_id`).
 * - Cadastros (categorias, canais, contas, fornecedores) podem ser da empresa
 *   toda (`loja_id` nulo) ou exclusivos de uma loja.
 * - Valores em dinheiro são `numeric(14,2)` (nunca float).
 * - `legacy_id` guarda o id do painel antigo para reimportar sem duplicar.
 */
import {
  pgTable,
  pgEnum,
  uuid,
  text,
  date,
  numeric,
  integer,
  boolean,
  timestamp,
  char,
  primaryKey,
  uniqueIndex,
  unique,
  index,
} from "drizzle-orm/pg-core";

const timestamps = {
  criadoEm: timestamp("criado_em", { withTimezone: true }).defaultNow().notNull(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
};

// ---------------------------------------------------------------- Empresa ---

export const lojas = pgTable("lojas", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  nome: text("nome").notNull(),
  ativa: boolean("ativa").default(true).notNull(),
  ...timestamps,
});

// -------------------------------------------------------------- Cadastros ---

export const tipoLancamento = pgEnum("tipo_lancamento", ["entrada", "saida"]);
export const statusLancamento = pgEnum("status_lancamento", ["pago", "pendente"]);
export const tipoRecorrencia = pgEnum("tipo_recorrencia", ["recorrente", "parcelamento"]);

/** Categorias de saída (Fornecedor, Marketing, Custo Fixo...). */
export const categorias = pgTable(
  "categorias",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lojaId: uuid("loja_id").references(() => lojas.id),
    nome: text("nome").notNull(),
    ativa: boolean("ativa").default(true).notNull(),
    ...timestamps,
  },
  (t) => [unique("categorias_loja_nome").on(t.lojaId, t.nome).nullsNotDistinct()],
);

/** Canais de venda / origem das entradas (TikTok, Shopee, Mercado Livre...). */
export const canais = pgTable(
  "canais",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lojaId: uuid("loja_id").references(() => lojas.id),
    nome: text("nome").notNull(),
    ativo: boolean("ativo").default(true).notNull(),
    ...timestamps,
  },
  (t) => [unique("canais_loja_nome").on(t.lojaId, t.nome).nullsNotDistinct()],
);

export const meiosPagamento = pgTable("meios_pagamento", {
  id: uuid("id").primaryKey().defaultRandom(),
  nome: text("nome").notNull().unique(),
  ativo: boolean("ativo").default(true).notNull(),
  ...timestamps,
});

/** Contas bancárias / carteiras (Santander, Nubank, Mercado Pago...). */
export const contas = pgTable(
  "contas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lojaId: uuid("loja_id").references(() => lojas.id),
    nome: text("nome").notNull(),
    ativa: boolean("ativa").default(true).notNull(),
    ...timestamps,
  },
  (t) => [unique("contas_loja_nome").on(t.lojaId, t.nome).nullsNotDistinct()],
);

export const fornecedores = pgTable(
  "fornecedores",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nome: text("nome").notNull().unique(),
    cidade: text("cidade"),
    contato: text("contato"),
    obs: text("obs"),
    ativo: boolean("ativo").default(true).notNull(),
    ...timestamps,
  },
);

/** Produtos (por enquanto só a REF). Base para o módulo de estoque. */
export const produtos = pgTable(
  "produtos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lojaId: uuid("loja_id").references(() => lojas.id).notNull(),
    ref: text("ref").notNull(),
    nome: text("nome"),
    fornecedorId: uuid("fornecedor_id").references(() => fornecedores.id),
    ativo: boolean("ativo").default(true).notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex("produtos_loja_ref").on(t.lojaId, t.ref)],
);

// ------------------------------------------------------------- Financeiro ---

/** Despesas recorrentes e parcelamentos; geram lançamentos mês a mês. */
export const recorrencias = pgTable("recorrencias", {
  id: uuid("id").primaryKey().defaultRandom(),
  lojaId: uuid("loja_id").references(() => lojas.id).notNull(),
  tipo: tipoRecorrencia("tipo").notNull(),
  descricao: text("descricao").notNull(),
  valor: numeric("valor", { precision: 14, scale: 2 }).notNull(),
  categoriaId: uuid("categoria_id").references(() => categorias.id),
  contaId: uuid("conta_id").references(() => contas.id),
  meioId: uuid("meio_id").references(() => meiosPagamento.id),
  fornecedorId: uuid("fornecedor_id").references(() => fornecedores.id),
  diaVencimento: integer("dia_vencimento"),
  /** Primeiro mês (AAAA-MM). */
  inicio: char("inicio", { length: 7 }),
  /** Último mês (AAAA-MM); nulo = sem fim. */
  fim: char("fim", { length: 7 }),
  /** Só para parcelamento. */
  parcelas: integer("parcelas"),
  ativa: boolean("ativa").default(true).notNull(),
  legacyId: text("legacy_id").unique(),
  ...timestamps,
});

export const lancamentos = pgTable(
  "lancamentos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lojaId: uuid("loja_id").references(() => lojas.id).notNull(),
    tipo: tipoLancamento("tipo").notNull(),
    data: date("data").notNull(),
    valor: numeric("valor", { precision: 14, scale: 2 }).notNull(),
    descricao: text("descricao"),
    /** Saídas: categoria da despesa. */
    categoriaId: uuid("categoria_id").references(() => categorias.id),
    /** Entradas: canal de venda de onde veio o dinheiro. */
    canalId: uuid("canal_id").references(() => canais.id),
    meioId: uuid("meio_id").references(() => meiosPagamento.id),
    contaId: uuid("conta_id").references(() => contas.id),
    fornecedorId: uuid("fornecedor_id").references(() => fornecedores.id),
    status: statusLancamento("status").default("pago").notNull(),
    /** Mês de competência (AAAA-MM), quando difere do mês de caixa. */
    competencia: char("competencia", { length: 7 }),
    pedidos: integer("pedidos"),
    pares: integer("pares"),
    amostraValor: numeric("amostra_valor", { precision: 14, scale: 2 }),
    link: text("link"),
    obs: text("obs"),
    recorrenciaId: uuid("recorrencia_id").references(() => recorrencias.id),
    /** Mês da recorrência a que este lançamento corresponde (AAAA-MM). */
    recorrenciaMes: char("recorrencia_mes", { length: 7 }),
    /** Conta preenchida por inferência na importação (conferir). */
    contaInferida: boolean("conta_inferida").default(false).notNull(),
    /** Entrada que não é faturamento (ex.: resgate de aplicação). */
    naoFaturamento: boolean("nao_faturamento").default(false).notNull(),
    legacyId: text("legacy_id"),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("lancamentos_loja_legacy").on(t.lojaId, t.legacyId),
    index("lancamentos_loja_data").on(t.lojaId, t.data),
  ],
);

/** REFs de produto ligadas a um lançamento (um pagamento pode cobrir várias). */
export const lancamentoProdutos = pgTable(
  "lancamento_produtos",
  {
    lancamentoId: uuid("lancamento_id")
      .references(() => lancamentos.id, { onDelete: "cascade" })
      .notNull(),
    produtoId: uuid("produto_id").references(() => produtos.id).notNull(),
  },
  (t) => [primaryKey({ columns: [t.lancamentoId, t.produtoId] })],
);

/** Meses fechados não aceitam lançamentos novos nem edição. */
export const mesesFechados = pgTable(
  "meses_fechados",
  {
    lojaId: uuid("loja_id").references(() => lojas.id).notNull(),
    /** AAAA-MM */
    mes: char("mes", { length: 7 }).notNull(),
    fechadoEm: timestamp("fechado_em", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.lojaId, t.mes] })],
);

// --------------------------------------------------------------- Usuários ---

/** proprietario: dono da empresa, acesso total. admin: gerencia tudo. operador: lança no dia a dia. */
export const papelUsuario = pgEnum("papel_usuario", ["proprietario", "admin", "operador"]);

export const usuarios = pgTable("usuarios", {
  id: uuid("id").primaryKey().defaultRandom(),
  nome: text("nome").notNull(),
  /** Login (minúsculo, sem espaços). */
  usuario: text("usuario").notNull().unique(),
  /** scrypt: "salt:hash" em hex. Nunca a senha em texto. */
  senhaHash: text("senha_hash").notNull(),
  papel: papelUsuario("papel").default("operador").notNull(),
  ativo: boolean("ativo").default(true).notNull(),
  ultimoAcesso: timestamp("ultimo_acesso", { withTimezone: true }),
  ...timestamps,
});

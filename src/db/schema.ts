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
  jsonb,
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

/**
 * Resultado real do mês (por competência), como no Resumo Financeiro do Mercado Turbo:
 * das vendas ao lucro real. Os lançamentos mostram o caixa (o que passou pela conta);
 * este fechamento mostra o que o mês de vendas deu de lucro. Valores positivos.
 */
export const resultadosMes = pgTable(
  "resultados_mes",
  {
    lojaId: uuid("loja_id").references(() => lojas.id).notNull(),
    /** AAAA-MM */
    mes: char("mes", { length: 7 }).notNull(),
    faturamentoBruto: numeric("faturamento_bruto", { precision: 14, scale: 2 }).default("0").notNull(),
    cancelado: numeric("cancelado", { precision: 14, scale: 2 }).default("0").notNull(),
    /** Custo dos produtos vendidos (pares × custo por par). */
    custoProdutos: numeric("custo_produtos", { precision: 14, scale: 2 }).default("0").notNull(),
    tarifa: numeric("tarifa", { precision: 14, scale: 2 }).default("0").notNull(),
    frete: numeric("frete", { precision: 14, scale: 2 }).default("0").notNull(),
    imposto: numeric("imposto", { precision: 14, scale: 2 }).default("0").notNull(),
    ads: numeric("ads", { precision: 14, scale: 2 }).default("0").notNull(),
    despesasOperacao: numeric("despesas_operacao", { precision: 14, scale: 2 }).default("0").notNull(),
    custosFixos: numeric("custos_fixos", { precision: 14, scale: 2 }).default("0").notNull(),
    proLabore: numeric("pro_labore", { precision: 14, scale: 2 }).default("0").notNull(),
    paresVendidos: integer("pares_vendidos"),
    /** Posição de caixa no fechamento (opcional). */
    saldoConta: numeric("saldo_conta", { precision: 14, scale: 2 }),
    aReceber: numeric("a_receber", { precision: 14, scale: 2 }),
    aPagarFornecedores: numeric("a_pagar_fornecedores", { precision: 14, scale: 2 }),
    /** De onde vieram os números (ex.: "Resumo Financeiro do Mercado Turbo"). */
    fonte: text("fonte"),
    obs: text("obs"),
    ...timestamps,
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

// ---------------------------------------------------------- Mercado Livre ---

/**
 * Aplicativo criado pelo dono no DevCenter do Mercado Livre (um só para a empresa).
 * A chave secreta fica cifrada com a SESSION_SECRET (src/lib/cifra.ts).
 */
export const mlAplicativo = pgTable("ml_aplicativo", {
  id: integer("id").primaryKey().default(1),
  clientId: text("client_id").notNull(),
  clientSecret: text("client_secret_cifrado").notNull(),
  ...timestamps,
});

/** Conta do Mercado Livre ligada a uma loja, com os tokens (cifrados) e o estado da sincronização. */
export const mlContas = pgTable("ml_contas", {
  id: uuid("id").primaryKey().defaultRandom(),
  lojaId: uuid("loja_id").references(() => lojas.id).notNull().unique(),
  mlUserId: text("ml_user_id").notNull(),
  apelido: text("apelido"),
  accessToken: text("access_token_cifrado").notNull(),
  refreshToken: text("refresh_token_cifrado").notNull(),
  expiraEm: timestamp("expira_em", { withTimezone: true }).notNull(),
  /** Primeira venda que o HUB busca (data de criação do pedido). */
  buscarDesde: timestamp("buscar_desde", { withTimezone: true }).notNull(),
  /** Carga inicial: até onde já foi (data de criação do último pedido lido). */
  cargaCursor: timestamp("carga_cursor", { withTimezone: true }),
  cargaConcluida: boolean("carga_concluida").default(false).notNull(),
  /** Início da última sincronização que terminou bem. */
  ultimaSync: timestamp("ultima_sync", { withTimezone: true }),
  ultimoErro: text("ultimo_erro"),
  /** Última leitura das despesas (Ads e faturamento), feita a cada 10 minutos. */
  custosSync: timestamp("custos_sync", { withTimezone: true }),
  /** Anunciante do Product Ads; "" = a conta não anuncia. */
  advertiserId: text("advertiser_id"),
  adsErro: text("ads_erro"),
  faturamentoErro: text("faturamento_erro"),
  ...timestamps,
});

/** Custo de Ads (Product Ads) por dia, lido da API de publicidade (últimos 90 dias). */
export const mlAdsDia = pgTable(
  "ml_ads_dia",
  {
    lojaId: uuid("loja_id").references(() => lojas.id).notNull(),
    dia: date("dia").notNull(),
    custo: numeric("custo", { precision: 14, scale: 2 }).notNull(),
    /** Vendas atribuídas aos anúncios (total_amount). */
    receita: numeric("receita", { precision: 14, scale: 2 }).default("0").notNull(),
    cliques: integer("cliques").default(0).notNull(),
    impressoes: integer("impressoes").default(0).notNull(),
    ...timestamps,
  },
  (t) => [primaryKey({ columns: [t.lojaId, t.dia] })],
);

/**
 * Cobranças e bônus da fatura mensal do Mercado Livre (grupo ML) e do Mercado Pago (grupo MP),
 * como aparecem no resumo da fatura. Reescritas a cada leitura do mês.
 */
export const mlCobrancas = pgTable(
  "ml_cobrancas",
  {
    lojaId: uuid("loja_id").references(() => lojas.id).notNull(),
    /** Mês da fatura (AAAA-MM, da chave do período). */
    mes: char("mes", { length: 7 }).notNull(),
    grupo: text("grupo").notNull(),
    /** cobranca | bonus */
    tipo: text("tipo").notNull(),
    rotulo: text("rotulo").notNull(),
    valor: numeric("valor", { precision: 14, scale: 2 }).notNull(),
    periodoDe: date("periodo_de"),
    periodoAte: date("periodo_ate"),
    /** OPEN = fatura ainda acumulando. */
    situacao: text("situacao"),
    ...timestamps,
  },
  (t) => [primaryKey({ columns: [t.lojaId, t.mes, t.grupo, t.tipo, t.rotulo] })],
);

/** Pedidos (vendas) do Mercado Livre, copiados da API e atualizados a cada sincronização. */
export const pedidosMl = pgTable(
  "pedidos_ml",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lojaId: uuid("loja_id").references(() => lojas.id).notNull(),
    mlOrderId: text("ml_order_id").notNull(),
    packId: text("pack_id"),
    criadoMl: timestamp("criado_ml", { withTimezone: true }).notNull(),
    atualizadoMl: timestamp("atualizado_ml", { withTimezone: true }),
    /** paid, cancelled, partially_refunded... (status do Mercado Livre). */
    status: text("status").notNull(),
    /** Valor dos produtos (total_amount). */
    total: numeric("total", { precision: 14, scale: 2 }).notNull(),
    /** Tarifa de venda do Mercado Livre (soma dos itens). */
    tarifa: numeric("tarifa", { precision: 14, scale: 2 }).default("0").notNull(),
    /** Quanto o vendedor pagou de frete; nulo = ainda não consultado. */
    frete: numeric("frete", { precision: 14, scale: 2 }),
    unidades: integer("unidades").default(0).notNull(),
    /** [{ id, titulo, sku, variacao, qtd, preco, tarifa }] */
    itens: jsonb("itens").$type<ItemPedidoMl[]>().notNull(),
    comprador: text("comprador"),
    envioId: text("envio_id"),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("pedidos_ml_loja_pedido").on(t.lojaId, t.mlOrderId),
    index("pedidos_ml_loja_criado").on(t.lojaId, t.criadoMl),
  ],
);

export type ItemPedidoMl = {
  id: string; titulo: string; sku: string | null; variacao: string | null;
  qtd: number; preco: number; tarifa: number;
};

// ---------------------------------------------------------------- Shopee ---

/** Aplicativo do HUB na Shopee Open Platform (um só). A Partner Key fica cifrada. */
export const shopeeAplicativo = pgTable("shopee_aplicativo", {
  id: integer("id").primaryKey().default(1),
  partnerId: text("partner_id").notNull(),
  partnerKey: text("partner_key_cifrada").notNull(),
  ...timestamps,
});

/** Loja da Shopee ligada a uma loja do HUB, com os tokens (cifrados) e o estado da sincronização. */
export const shopeeContas = pgTable("shopee_contas", {
  id: uuid("id").primaryKey().defaultRandom(),
  lojaId: uuid("loja_id").references(() => lojas.id).notNull().unique(),
  shopId: text("shop_id").notNull(),
  nome: text("nome"),
  accessToken: text("access_token_cifrado").notNull(),
  refreshToken: text("refresh_token_cifrado").notNull(),
  expiraEm: timestamp("expira_em", { withTimezone: true }).notNull(),
  /** Até quando a loja autorizou o HUB (a Shopee pede de novo depois disso). */
  autorizacaoAte: timestamp("autorizacao_ate", { withTimezone: true }),
  /** Primeira venda que o HUB busca (data de criação do pedido). */
  buscarDesde: timestamp("buscar_desde", { withTimezone: true }).notNull(),
  /** Carga inicial: até onde já foi (fim da última janela lida). */
  cargaCursor: timestamp("carga_cursor", { withTimezone: true }),
  cargaConcluida: boolean("carga_concluida").default(false).notNull(),
  /** Início da última sincronização que terminou bem. */
  ultimaSync: timestamp("ultima_sync", { withTimezone: true }),
  ultimoErro: text("ultimo_erro"),
  /** Última leitura dos Ads (a cada 10 minutos). */
  adsSync: timestamp("ads_sync", { withTimezone: true }),
  adsErro: text("ads_erro"),
  ...timestamps,
});

/** Custo de Ads da Shopee por dia (anúncios de busca e descoberta, todos somados). */
export const shopeeAdsDia = pgTable(
  "shopee_ads_dia",
  {
    lojaId: uuid("loja_id").references(() => lojas.id).notNull(),
    dia: date("dia").notNull(),
    custo: numeric("custo", { precision: 14, scale: 2 }).notNull(),
    /** Vendas atribuídas aos anúncios (broad_gmv). */
    receita: numeric("receita", { precision: 14, scale: 2 }).default("0").notNull(),
    cliques: integer("cliques").default(0).notNull(),
    impressoes: integer("impressoes").default(0).notNull(),
    ...timestamps,
  },
  (t) => [primaryKey({ columns: [t.lojaId, t.dia] })],
);

/** Pedidos (vendas) da Shopee, copiados da API e atualizados a cada sincronização. */
export const pedidosShopee = pgTable(
  "pedidos_shopee",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lojaId: uuid("loja_id").references(() => lojas.id).notNull(),
    orderSn: text("order_sn").notNull(),
    criadoShopee: timestamp("criado_shopee", { withTimezone: true }).notNull(),
    atualizadoShopee: timestamp("atualizado_shopee", { withTimezone: true }),
    /** UNPAID, READY_TO_SHIP, SHIPPED, COMPLETED, CANCELLED... (status da Shopee). */
    status: text("status").notNull(),
    /** Valor dos produtos com o desconto da loja (soma dos itens). */
    total: numeric("total", { precision: 14, scale: 2 }).notNull(),
    /** O que o comprador pagou (com frete e cupons). */
    pagoComprador: numeric("pago_comprador", { precision: 14, scale: 2 }),
    unidades: integer("unidades").default(0).notNull(),
    /** [{ id, titulo, sku, variacao, qtd, preco }] */
    itens: jsonb("itens").$type<ItemPedidoShopee[]>().notNull(),
    comprador: text("comprador"),
    /** O que a Shopee repassa para a loja (escrow_amount); nulo = ainda não consultado. */
    repasse: numeric("repasse", { precision: 14, scale: 2 }),
    /** Comissão + taxa de serviço + taxa de transação + afiliados. */
    tarifa: numeric("tarifa", { precision: 14, scale: 2 }),
    repasseLidoEm: timestamp("repasse_lido_em", { withTimezone: true }),
    /** Lido com o pedido concluído: o valor não muda mais. */
    repasseFinal: boolean("repasse_final").default(false).notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("pedidos_shopee_loja_pedido").on(t.lojaId, t.orderSn),
    index("pedidos_shopee_loja_criado").on(t.lojaId, t.criadoShopee),
  ],
);

export type ItemPedidoShopee = {
  id: string; titulo: string; sku: string | null; variacao: string | null; qtd: number; preco: number;
};

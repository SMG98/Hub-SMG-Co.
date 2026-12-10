CREATE TABLE "resultados_mes" (
	"loja_id" uuid NOT NULL,
	"mes" char(7) NOT NULL,
	"faturamento_bruto" numeric(14, 2) DEFAULT '0' NOT NULL,
	"cancelado" numeric(14, 2) DEFAULT '0' NOT NULL,
	"custo_produtos" numeric(14, 2) DEFAULT '0' NOT NULL,
	"tarifa" numeric(14, 2) DEFAULT '0' NOT NULL,
	"frete" numeric(14, 2) DEFAULT '0' NOT NULL,
	"imposto" numeric(14, 2) DEFAULT '0' NOT NULL,
	"ads" numeric(14, 2) DEFAULT '0' NOT NULL,
	"despesas_operacao" numeric(14, 2) DEFAULT '0' NOT NULL,
	"custos_fixos" numeric(14, 2) DEFAULT '0' NOT NULL,
	"pro_labore" numeric(14, 2) DEFAULT '0' NOT NULL,
	"pares_vendidos" integer,
	"saldo_conta" numeric(14, 2),
	"a_receber" numeric(14, 2),
	"a_pagar_fornecedores" numeric(14, 2),
	"fonte" text,
	"obs" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "resultados_mes_loja_id_mes_pk" PRIMARY KEY("loja_id","mes")
);
--> statement-breakpoint
ALTER TABLE "resultados_mes" ADD CONSTRAINT "resultados_mes_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Novembro/2026 da La Tua Boutique, do relatório "Novembro de 2026 — resultado final" (03/12/2026):
-- faturamento, cancelados, custo, tarifa e frete do Resumo Financeiro do Mercado Turbo; Ads, imposto,
-- despesas, custos fixos, pró-labore e posição de caixa informados pelo Nathan. Num banco sem a loja, não faz nada.
INSERT INTO "resultados_mes" ("loja_id", "mes", "faturamento_bruto", "cancelado", "custo_produtos", "tarifa", "frete",
  "imposto", "ads", "despesas_operacao", "custos_fixos", "pro_labore", "pares_vendidos",
  "saldo_conta", "a_receber", "a_pagar_fornecedores", "fonte", "obs")
SELECT "id", '2026-11', 224314.37, 20420.03, 114296.32, 25375.08, 33942.18,
  870.00, 9700.00, 1263.85, 1117.04, 2410.10, 1971,
  24325.56, 77055.71, 80432.64, 'Resumo Financeiro do Mercado Turbo + valores pagos informados pelo Nathan',
  'Imposto pago R$ 870,00 (o sistema calculava R$ 7.957,64); Ads pago R$ 9.700,00 (o sistema mostrava R$ 13.742,27). Posição de caixa em 02/12/2026.'
FROM "lojas" WHERE "slug" = 'la-tua-boutique'
ON CONFLICT DO NOTHING;

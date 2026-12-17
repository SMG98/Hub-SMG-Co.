CREATE TABLE "ml_ads_dia" (
	"loja_id" uuid NOT NULL,
	"dia" date NOT NULL,
	"custo" numeric(14, 2) NOT NULL,
	"receita" numeric(14, 2) DEFAULT '0' NOT NULL,
	"cliques" integer DEFAULT 0 NOT NULL,
	"impressoes" integer DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ml_ads_dia_loja_id_dia_pk" PRIMARY KEY("loja_id","dia")
);
--> statement-breakpoint
CREATE TABLE "ml_cobrancas" (
	"loja_id" uuid NOT NULL,
	"mes" char(7) NOT NULL,
	"grupo" text NOT NULL,
	"tipo" text NOT NULL,
	"rotulo" text NOT NULL,
	"valor" numeric(14, 2) NOT NULL,
	"periodo_de" date,
	"periodo_ate" date,
	"situacao" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ml_cobrancas_loja_id_mes_grupo_tipo_rotulo_pk" PRIMARY KEY("loja_id","mes","grupo","tipo","rotulo")
);
--> statement-breakpoint
ALTER TABLE "ml_contas" ADD COLUMN "custos_sync" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ml_contas" ADD COLUMN "advertiser_id" text;--> statement-breakpoint
ALTER TABLE "ml_contas" ADD COLUMN "ads_erro" text;--> statement-breakpoint
ALTER TABLE "ml_contas" ADD COLUMN "faturamento_erro" text;--> statement-breakpoint
ALTER TABLE "ml_ads_dia" ADD CONSTRAINT "ml_ads_dia_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ml_cobrancas" ADD CONSTRAINT "ml_cobrancas_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE no action ON UPDATE no action;
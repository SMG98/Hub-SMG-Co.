CREATE TABLE "pedidos_shopee" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"loja_id" uuid NOT NULL,
	"order_sn" text NOT NULL,
	"criado_shopee" timestamp with time zone NOT NULL,
	"atualizado_shopee" timestamp with time zone,
	"status" text NOT NULL,
	"total" numeric(14, 2) NOT NULL,
	"pago_comprador" numeric(14, 2),
	"unidades" integer DEFAULT 0 NOT NULL,
	"itens" jsonb NOT NULL,
	"comprador" text,
	"repasse" numeric(14, 2),
	"tarifa" numeric(14, 2),
	"repasse_lido_em" timestamp with time zone,
	"repasse_final" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shopee_ads_dia" (
	"loja_id" uuid NOT NULL,
	"dia" date NOT NULL,
	"custo" numeric(14, 2) NOT NULL,
	"receita" numeric(14, 2) DEFAULT '0' NOT NULL,
	"cliques" integer DEFAULT 0 NOT NULL,
	"impressoes" integer DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shopee_ads_dia_loja_id_dia_pk" PRIMARY KEY("loja_id","dia")
);
--> statement-breakpoint
CREATE TABLE "shopee_aplicativo" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"partner_id" text NOT NULL,
	"partner_key_cifrada" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shopee_contas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"loja_id" uuid NOT NULL,
	"shop_id" text NOT NULL,
	"nome" text,
	"access_token_cifrado" text NOT NULL,
	"refresh_token_cifrado" text NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"autorizacao_ate" timestamp with time zone,
	"buscar_desde" timestamp with time zone NOT NULL,
	"carga_cursor" timestamp with time zone,
	"carga_concluida" boolean DEFAULT false NOT NULL,
	"ultima_sync" timestamp with time zone,
	"ultimo_erro" text,
	"ads_sync" timestamp with time zone,
	"ads_erro" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shopee_contas_loja_id_unique" UNIQUE("loja_id")
);
--> statement-breakpoint
ALTER TABLE "pedidos_shopee" ADD CONSTRAINT "pedidos_shopee_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shopee_ads_dia" ADD CONSTRAINT "shopee_ads_dia_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shopee_contas" ADD CONSTRAINT "shopee_contas_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pedidos_shopee_loja_pedido" ON "pedidos_shopee" USING btree ("loja_id","order_sn");--> statement-breakpoint
CREATE INDEX "pedidos_shopee_loja_criado" ON "pedidos_shopee" USING btree ("loja_id","criado_shopee");
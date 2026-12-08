CREATE TABLE "ml_aplicativo" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"client_id" text NOT NULL,
	"client_secret_cifrado" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ml_contas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"loja_id" uuid NOT NULL,
	"ml_user_id" text NOT NULL,
	"apelido" text,
	"access_token_cifrado" text NOT NULL,
	"refresh_token_cifrado" text NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"buscar_desde" timestamp with time zone NOT NULL,
	"carga_cursor" timestamp with time zone,
	"carga_concluida" boolean DEFAULT false NOT NULL,
	"ultima_sync" timestamp with time zone,
	"ultimo_erro" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ml_contas_loja_id_unique" UNIQUE("loja_id")
);
--> statement-breakpoint
CREATE TABLE "pedidos_ml" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"loja_id" uuid NOT NULL,
	"ml_order_id" text NOT NULL,
	"pack_id" text,
	"criado_ml" timestamp with time zone NOT NULL,
	"atualizado_ml" timestamp with time zone,
	"status" text NOT NULL,
	"total" numeric(14, 2) NOT NULL,
	"tarifa" numeric(14, 2) DEFAULT '0' NOT NULL,
	"frete" numeric(14, 2),
	"unidades" integer DEFAULT 0 NOT NULL,
	"itens" jsonb NOT NULL,
	"comprador" text,
	"envio_id" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ml_contas" ADD CONSTRAINT "ml_contas_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pedidos_ml" ADD CONSTRAINT "pedidos_ml_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pedidos_ml_loja_pedido" ON "pedidos_ml" USING btree ("loja_id","ml_order_id");--> statement-breakpoint
CREATE INDEX "pedidos_ml_loja_criado" ON "pedidos_ml" USING btree ("loja_id","criado_ml");
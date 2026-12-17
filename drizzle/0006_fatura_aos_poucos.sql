ALTER TABLE "ml_contas" ADD COLUMN "fatura_lidas" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "ml_contas" ADD COLUMN "fatura_proxima" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ml_contas" ADD COLUMN "fatura_pendentes" integer DEFAULT 0 NOT NULL;
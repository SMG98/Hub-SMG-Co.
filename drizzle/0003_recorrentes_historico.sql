-- Despesas recorrentes do painel antigo (La Tua Boutique): completa os cadastros
-- e liga ao cadastro os pagamentos que tinham sido lançados à mão, sem vínculo.
-- Só mexe em registros com legacy_id do painel antigo; num banco vazio não faz nada.
UPDATE "recorrencias" SET "tipo" = 'parcelamento', "parcelas" = 10, "inicio" = '2026-08', "fim" = '2027-05', "dia_vencimento" = 10
  WHERE "legacy_id" = 'rmsxnohjem1b';--> statement-breakpoint
UPDATE "recorrencias" SET "dia_vencimento" = 30 WHERE "legacy_id" = 'rmsxn4zom6g4';--> statement-breakpoint
UPDATE "recorrencias" SET "dia_vencimento" = 10 WHERE "legacy_id" = 'rmsxneaktgvq';--> statement-breakpoint
UPDATE "recorrencias" SET "dia_vencimento" = 20 WHERE "legacy_id" = 'rmt1jog9f8gw';--> statement-breakpoint
UPDATE "recorrencias" r SET "conta_id" = c."id" FROM "contas" c
  WHERE r."legacy_id" IN ('rmsxnohjem1b', 'rmsxn4zom6g4', 'rmsxneaktgvq', 'rmt1jog9f8gw') AND r."conta_id" IS NULL
    AND c."nome" = 'Mercado Pago' AND (c."loja_id" IS NULL OR c."loja_id" = r."loja_id");--> statement-breakpoint
UPDATE "recorrencias" r SET "meio_id" = m."id" FROM "meios_pagamento" m
  WHERE r."legacy_id" IN ('rmsxnohjem1b', 'rmsxn4zom6g4', 'rmsxneaktgvq', 'rmt1jog9f8gw') AND r."meio_id" IS NULL
    AND m."nome" = 'PIX';--> statement-breakpoint
UPDATE "lancamentos" l SET "recorrencia_id" = r."id", "recorrencia_mes" = v."mes"
  FROM (VALUES
    ('tmuvpip1m3j5a', 'rmsxn4zom6g4', '2026-09'),
    ('tmw41c5slt6ky', 'rmsxn4zom6g4', '2026-10'),
    ('tmx54qxp7vewb', 'rmsxn4zom6g4', '2026-11'),
    ('tmv1f5kfd1w3y', 'rmsxneaktgvq', '2026-10'),
    ('tmww8onfapimw', 'rmt1jog9f8gw', '2026-11')
  ) AS v("lanc", "rec", "mes")
  JOIN "recorrencias" r ON r."legacy_id" = v."rec"
  WHERE l."legacy_id" = v."lanc" AND l."loja_id" = r."loja_id" AND l."recorrencia_id" IS NULL;

# HUB SMG & Co.

Sistema interno para o operacional e o banco de dados da SMG & Co.: financeiro, estoque, vendas e
fornecedores, com várias lojas (a primeira é a La Tua Boutique).

## Stack

- **Next.js** (App Router, TypeScript, Tailwind) — telas e servidor no mesmo projeto.
- **Postgres** — em produção no **Supabase**; localmente qualquer Postgres 16+.
- **Drizzle ORM** — esquema em `src/db/schema.ts`, migrações em `drizzle/`.
- Hospedagem: **Vercel** (cada PR ganha um link de pré-visualização).

## Estrutura

```
src/
  app/                 telas (Next.js)
  db/schema.ts         modelo do banco (lojas, cadastros, financeiro)
  db/index.ts          conexão
  modules/financeiro/  consultas e regras do financeiro
  modules/README.md    módulos previstos (estoque, vendas, fornecedores)
scripts/importar-seed.ts  importa o painel antigo e confere os totais
seed/la-tua-boutique/     dados exportados do painel antigo (jun–dez/2026)
drizzle/                  migrações SQL
```

## Modelo de dados

- `usuarios` — login, senha (hash) e papel.
- `lojas` — cada registro operacional pertence a uma loja.
- Cadastros: `categorias` (saídas), `canais` (origem das entradas), `meios_pagamento`, `contas`,
  `fornecedores`, `produtos` (REF). Categorias, canais e contas com `loja_id` nulo valem para todas as lojas.
- Financeiro: `lancamentos` (entrada/saída, pago/pendente, competência, pares, conta inferida,
  não-faturamento), `lancamento_produtos` (REFs de um pagamento), `recorrencias`
  (recorrente/parcelamento) e `meses_fechados` (bloqueiam lançar e editar).
- Valores em `numeric(14,2)`. `legacy_id` guarda o id do painel antigo, então a importação pode
  rodar de novo sem duplicar.

## Rodando localmente

```bash
npm install
cp .env.example .env          # ajuste DATABASE_URL
npm run db:migrate            # cria as tabelas
npm run db:seed               # importa a La Tua Boutique e confere os totais
npm run usuario:criar -- --nome "Stevam Gonçalves" --usuario stevam --papel proprietario
npm run dev
```

A importação termina conferindo com o painel antigo: 276 lançamentos, entradas R$ 274.110,64,
saídas pagas R$ 316.965,21, a pagar R$ 1.029,60, faturamento (sem a entrada XP) R$ 256.778,58.

## Login

Todo o HUB exige login (usuário e senha). As senhas ficam só como hash (scrypt) na tabela `usuarios`;
a sessão é um cookie assinado com `SESSION_SECRET`, válido por 7 dias. Papéis: `proprietario`
(Stevam Gonçalves), `admin` e `operador`. `npm run usuario:criar` cria ou troca a senha de um usuário;
sem `--senha`, gera uma aleatória e mostra uma única vez.

Depois de mudar `src/db/schema.ts`: `npm run db:generate` e `npm run db:migrate`.

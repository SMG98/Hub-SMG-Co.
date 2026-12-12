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

## Configurar o banco (passo a passo)

Você precisa fazer isso uma vez só. Leva uns 5 minutos.

1. **Crie o banco no Supabase.** Entre em [supabase.com](https://supabase.com), faça login e clique em
   **New project**. Dê um nome (ex.: `hub-smg`), crie uma **senha do banco** (anote, vai precisar no
   passo 2) e escolha a região **South America (São Paulo)**. Clique em **Create new project** e espere
   uns 2 minutos até ele ficar pronto.
2. **Copie o endereço do banco.** No projeto, clique no botão **Connect** (no topo da tela), procure
   **Session pooler** e copie o endereço que começa com `postgresql://postgres.`.
3. **Rode a configuração:**
   ```bash
   npm install
   npm run setup
   ```
   Ele pede o endereço: cole o do passo 2 e aperte Enter. Se o endereço tiver `[YOUR-PASSWORD]`, ele
   pede a senha do banco em seguida. Não precisa editar o `.env` à mão (evite o TextEdit, que pode
   estragar o arquivo). Se não conectar, ele mostra o motivo e pergunta de novo.
4. **Pronto:** ele cria as tabelas, importa os lançamentos da La Tua Boutique (conferindo os totais com
   o painel antigo) e cria o usuário do Stevam Gonçalves. No fim aparece **`Senha gerada: ...`**: anote
   essa senha, ela só aparece uma vez.
5. **Abra o HUB:** `npm run dev` e acesse http://localhost:3000. Entre com o usuário `stevam` e a senha
   do passo 4.

Pode rodar `npm run setup` de novo quando quiser (por exemplo, depois de atualizar o código): nada é
duplicado e a senha não muda. Para trocar a senha do Stevam:

```bash
npm run usuario:criar -- --nome "Stevam Gonçalves" --usuario stevam --papel proprietario
```

Para ver as tabelas e os dados, use o **Table Editor** do Supabase.

## Mercado Livre (vendas em tempo real)

A tela **Mercado Livre** do HUB lê as vendas direto da API oficial do Mercado Livre (o Mercado Turbo
não tem API aberta; ele lê da mesma fonte). Para ligar, depois de atualizar o código rode
`npm run setup` uma vez (cria as tabelas novas), abra o HUB e siga os 3 passos da tela: criar o
aplicativo no DevCenter do Mercado Livre, colar App ID e Chave secreta, autorizar.

- A chave secreta e os tokens ficam cifrados no banco (com a `SESSION_SECRET`).
- Na primeira vez o HUB traz o histórico desde o mês mais antigo do financeiro (até 12 meses).
- Com a tela aberta, busca o que mudou a cada 30 segundos (vendas novas, cancelamentos).
- Rodando no Mac, o retorno da autorização vai para `https://www.google.com.br/` e a pessoa cola o
  endereço no HUB. Com o HUB num domínio https, use
  `ML_REDIRECT_URI=https://<domínio>/mercado-livre/retorno` no `.env` e o retorno fica automático.
- Os números do ML não entram nos lançamentos (os saques do Mercado Pago já estão lá).

### Comandos avulsos

- `npm run db:migrate`: cria/atualiza as tabelas.
- `npm run db:seed`: importa a La Tua Boutique e confere os totais.
- `npm run usuario:criar -- --nome "Nome" --usuario login [--papel admin] [--senha ...]`: cria ou atualiza um usuário.
- `npm run usuario:papel -- --usuario login --papel proprietario`: troca só o papel, sem mexer na senha.
- Depois de mudar `src/db/schema.ts`: `npm run db:generate` e `npm run db:migrate`.

A importação termina conferindo com o painel antigo: 276 lançamentos, entradas R$ 274.110,64,
saídas pagas R$ 316.965,21, a pagar R$ 1.029,60, faturamento (sem a entrada XP) R$ 256.778,58.

## Jarvis (assessor de voz)

Botão dourado no canto de todas as telas. Abre o painel do assessor: saudação, **briefing do dia** em cartões
(Mercado Livre hoje, vendas e saídas do mês, contas fixas a pagar, último lucro real) e as respostas com os números em destaque.
Diga **"Bom dia, Jarvis"** (ou "resumo do dia") para ouvir o briefing. Com o microfone ligado, diga **"Olá Jarvis"** e faça o pedido
(ex.: "qual foi o lucro de novembro?", "quanto paguei à Noriva em outubro?", "quais contas fixas faltam pagar?",
"abra o relatório de novembro"). Ele responde falando e por escrito, e pode abrir a tela certa. Também aceita pergunta digitada.

- **Sem custo**: o pedido é entendido dentro do próprio HUB (`src/modules/jarvis/local.ts`: palavras-chave, sinônimos,
  meses e nomes de categorias, fornecedores, canais e recorrentes, com tolerância a pequenos erros). Nenhuma chave necessária.
- **Só consulta**: não cria, edita nem apaga nada.
- Ouve pelo reconhecimento de voz do Google Chrome (pt-BR), só com a aba do HUB aberta. Ouvir não conta como uso:
  o login continua expirando após 30 min parado.
- **Voz mais humana (grátis)**: no **Microsoft Edge**, o Jarvis usa sozinho as vozes naturais da Microsoft
  (Antonio; também Francisca e Thalita), que o Edge oferece de graça. No Chrome elas não existem.
- **Voz no Chrome**: a voz neural "Faber" (Piper, pt-BR), gerada no próprio navegador, grátis. Na primeira vez o
  navegador baixa o modelo (~60 MB, do Hugging Face) e guarda; os arquivos WASM ficam em `public/voz/` (copiados do
  node_modules no `npm install`, `scripts/copiar-voz.mjs`). Dá para trocar pelas vozes do Chrome no botão de ajustes do Jarvis.
- **Opcional (pago)**: com `ANTHROPIC_API_KEY=` no `.env`, passa a usar o Claude para perguntas livres
  (`src/modules/jarvis/assistente.ts`, modelo trocável com `JARVIS_MODELO=`); se ele falhar, volta para o modo local.

## Telas

- **Início** (`/`): resultado do mês (faturamento, saídas pagas, resultado, a pagar), gráfico faturamento × saídas,
  saídas por categoria, entradas por canal, contas a pagar e últimos lançamentos. Troque o mês no seletor do topo.
- **Lançamentos** (`/lancamentos`): lista completa com filtros (mês, tipo, situação, categoria, canal, conta,
  fornecedor, busca por texto ou REF). Os filtros ficam no endereço, dá para salvar nos favoritos.
- **Mês a mês** (`/meses`): tabela de resultado por mês, saídas por categoria × mês e totais do período.
- **Cadastros** (`/cadastros`): categorias, canais, contas, meios, fornecedores, despesas recorrentes e REFs,
  com quanto cada um foi usado. Só consulta por enquanto.

Faturamento não inclui entradas marcadas como "não é venda" (o resgate XP de 16/10); elas aparecem como
"outras entradas" e contam só no resultado de caixa.

## Login

Todo o HUB exige login (usuário e senha). As senhas ficam só como hash (scrypt) na tabela `usuarios`;
a sessão é um cookie assinado com `SESSION_SECRET`, que vale só enquanto o navegador estiver aberto e expira após 30 minutos sem uso (o prazo renova a cada página aberta; a sincronização automática do Mercado Livre não conta como uso). Papéis: `proprietario`
(Stevam Gonçalves), `admin` e `operador`. `npm run usuario:criar` cria ou troca a senha de um usuário;
sem `--senha`, gera uma aleatória e mostra uma única vez.


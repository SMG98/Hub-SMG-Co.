/**
 * Configura o HUB do zero, num comando só:  npm run setup
 *
 * 1. Confere o .env. Se faltar o endereço do banco (ou ele não funcionar),
 *    pergunta aqui mesmo no Terminal e salva no .env. Gera a SESSION_SECRET.
 * 2. Cria/atualiza as tabelas no banco.
 * 3. Importa os dados da La Tua Boutique e confere os totais.
 * 4. Cria o usuário do Stevam Gonçalves (só na primeira vez) e mostra a senha.
 *
 * Pode rodar de novo sem problema: nada é duplicado e a senha do Stevam não muda.
 */
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

const passo = (n: number, t: string) => console.log(`\n[${n}/4] ${t}`);
const parar = (msg: string): never => {
  console.error(`\n✖ ${msg}\n`);
  process.exit(1);
};
const rodar = (cmd: string) => execSync(cmd, { stdio: "inherit", env: process.env });

// ------------------------------------------------------------------- .env ---

function lerEnv(): Record<string, string> {
  if (!existsSync(".env")) return {};
  const bruto = readFileSync(".env", "utf8");
  if (bruto.trimStart().startsWith("{\\rtf")) {
    console.log("  O .env foi salvo pelo TextEdit em formato RTF e ficou ilegível. Vou recriar.");
    return {};
  }
  const env: Record<string, string> = {};
  for (const linha of bruto.split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^["'“”]|["'“”]$/g, "").trim();
  }
  return env;
}

function salvarEnv(env: Record<string, string>) {
  writeFileSync(
    ".env",
    `# Gerado pelo npm run setup. Pode editar, mas prefira rodar o setup de novo.\n` +
      `DATABASE_URL=${env.DATABASE_URL ?? ""}\nSESSION_SECRET=${env.SESSION_SECRET ?? ""}\n` +
      // Mantém qualquer outra configuração que já estava no .env.
      Object.entries(env).filter(([k]) => k !== "DATABASE_URL" && k !== "SESSION_SECRET")
        .map(([k, v]) => `${k}=${v}\n`).join(""),
  );
}

/** Endereço com a senha escondida, para mostrar na tela. */
function mascarar(url: string) {
  return url.replace(/(\/\/[^:/@]+:)([^@]*)@/, (_, a) => `${a}****@`);
}

function descrever(url: string) {
  try {
    const u = new URL(url);
    return `servidor ${u.hostname}, porta ${u.port || "5432"}, usuário ${decodeURIComponent(u.username)}`;
  } catch {
    return "endereço em formato inválido";
  }
}

const local = (url: string) => /@(localhost|127\.0\.0\.1)[:/]/.test(url);
const cliente = (url: string) =>
  postgres(url, { prepare: false, ssl: local(url) ? false : "require", max: 1, connect_timeout: 15, onnotice: () => {} });

/** Tenta conectar. Devolve null se deu certo, ou a explicação do erro. */
async function testarConexao(url: string): Promise<string | null> {
  if (!/^postgres(ql)?:\/\//.test(url)) return "O endereço precisa começar com postgresql://";
  if (url.includes("[YOUR-PASSWORD]")) return "Ainda está escrito [YOUR-PASSWORD] no endereço: troque pela senha do banco.";
  if (/\s/.test(url)) return "O endereço tem espaço ou quebra de linha no meio. Copie de novo, numa linha só.";
  const sql = cliente(url);
  try {
    await sql`select 1`;
    return null;
  } catch (e) {
    const err = e as { code?: string; message?: string };
    const msg = `${err.code ?? ""} ${err.message ?? e}`;
    let dica = "Confira se copiou o endereço inteiro do Session pooler e se a senha está certa.";
    if (/28P01|password authentication failed/i.test(msg))
      dica = "A senha está errada. Use a senha do BANCO (Project Settings > Database > Reset database password), não a senha da sua conta do Supabase.";
    else if (/tenant or user not found/i.test(msg))
      dica = "O usuário ou a região do endereço não batem. Copie de novo o endereço do Session pooler, sem mudar nada além da senha.";
    else if (/ENOTFOUND|EAI_AGAIN|getaddrinfo/i.test(msg))
      dica = "Não achei o servidor. O endereço está incompleto ou com algum caractere a mais.";
    else if (/ECONNREFUSED|ETIMEDOUT|timeout|ENETUNREACH|EHOSTUNREACH/i.test(msg))
      dica = "O servidor não respondeu. Confira se o projeto no Supabase está ativo (não pausado) e se a internet não bloqueia a porta 5432.";
    else if (/max.*clients|too many/i.test(msg))
      dica = "O banco está com conexões demais. Espere um minuto e tente de novo.";
    else if (/URI malformed|Invalid URL/i.test(msg))
      dica = "A senha tem algum caractere especial que quebrou o endereço. Digite a senha separadamente quando eu pedir.";
    return `${dica}\n  Erro original: ${mask(msg.trim(), url)}`;
  } finally {
    await sql.end({ timeout: 1 }).catch(() => {});
  }
}

function mask(texto: string, url: string) {
  try {
    const senha = decodeURIComponent(new URL(url).password);
    // Senhas muito curtas não são trocadas no texto para não estragar a mensagem.
    return senha.length >= 4 ? texto.split(senha).join("****") : texto;
  } catch {
    return texto;
  }
}

/** Pergunta o endereço e a senha no Terminal e monta o DATABASE_URL. */
async function perguntarUrl(): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  console.log("\n  No Supabase: botão Connect (no topo do projeto) > Session pooler > copie o endereço.");
  let url = (await rl.question("  Cole o endereço aqui e aperte Enter:\n  > ")).trim().replace(/^["'“”]|["'“”]$/g, "");
  if (url.startsWith("DATABASE_URL=")) url = url.slice("DATABASE_URL=".length);
  const temSenha = /\/\/[^:/@]+:[^@]+@/.test(url) && !url.includes("[YOUR-PASSWORD]");
  if (!temSenha) {
    const senha = (await rl.question("  Agora digite a senha do banco e aperte Enter:\n  > ")).trim();
    const cod = encodeURIComponent(senha);
    url = url.includes("[YOUR-PASSWORD]")
      ? url.replace("[YOUR-PASSWORD]", cod)
      : url.replace(/\/\/([^:/@]+)(:[^@]*)?@/, `//$1:${cod}@`);
  }
  rl.close();
  return url;
}

// ------------------------------------------------------------------ setup ---

async function main() {
  passo(1, "Conferindo o banco de dados");
  const env = lerEnv();
  let url = (process.env.DATABASE_URL_SETUP ?? env.DATABASE_URL ?? "").trim();

  for (let tentativa = 1; ; tentativa++) {
    if (url) {
      console.log(`  Testando a conexão (${descrever(url)})...`);
      const erro = await testarConexao(url);
      if (!erro) break;
      console.log(`\n  ✖ Não conectou. ${erro}`);
    } else {
      console.log("  Ainda não tenho o endereço do banco.");
    }
    if (!process.stdin.isTTY || tentativa > 3) parar("Não consegui conectar no banco. Veja a mensagem acima.");
    url = await perguntarUrl();
  }
  console.log("  Conectou.");

  env.DATABASE_URL = url;
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) {
    env.SESSION_SECRET = randomBytes(32).toString("base64");
    console.log("  Gerei a SESSION_SECRET.");
  }
  salvarEnv(env);
  process.env.DATABASE_URL = env.DATABASE_URL;
  process.env.SESSION_SECRET = env.SESSION_SECRET;
  console.log(`  Salvei no .env: ${mascarar(url)}`);

  passo(2, "Criando as tabelas no banco");
  const sql = cliente(url);
  try {
    await migrate(drizzle(sql), { migrationsFolder: "drizzle" });
    console.log("  Tabelas prontas.");
  } catch (e) {
    parar(`Falha ao criar as tabelas: ${mask(String((e as Error).message ?? e), url)}`);
  }

  passo(3, "Importando os dados da La Tua Boutique");
  try {
    rodar("npx tsx scripts/importar-seed.ts");
  } catch {
    parar("A importação falhou ou os totais não bateram (veja as mensagens acima).");
  }

  passo(4, "Usuário do proprietário (Stevam Gonçalves)");
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from usuarios where usuario = 'stevam'`;
  await sql.end();
  if (n === 0) {
    rodar(`npx tsx scripts/criar-usuario.ts --nome "Stevam Gonçalves" --usuario stevam --papel proprietario`);
  } else {
    console.log('  O usuário "stevam" já existe; a senha não foi mexida.');
    console.log('  Para trocar: npm run usuario:criar -- --nome "Stevam Gonçalves" --usuario stevam --papel proprietario');
  }

  console.log("\n✔ Pronto. Agora rode `npm run dev` e abra http://localhost:3000\n");
  process.exit(0);
}

main().catch((e) => parar(String(e?.message ?? e)));

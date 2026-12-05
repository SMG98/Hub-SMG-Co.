/**
 * Configura o HUB do zero, num comando só:  npm run setup
 *
 * 1. Cria o .env (se não existir) e gera a SESSION_SECRET.
 * 2. Cria/atualiza as tabelas no banco.
 * 3. Importa os dados da La Tua Boutique e confere os totais.
 * 4. Cria o usuário do Stevam Gonçalves (só na primeira vez) e mostra a senha.
 *
 * Pode rodar de novo sem problema: nada é duplicado e a senha do Stevam não muda.
 */
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";

const passo = (n: number, t: string) => console.log(`\n[${n}/4] ${t}`);
const parar = (msg: string): never => {
  console.error(`\n✖ ${msg}\n`);
  process.exit(1);
};
const rodar = (cmd: string) => execSync(cmd, { stdio: "inherit", env: process.env });

// 1. .env
passo(1, "Conferindo o arquivo .env");
if (!existsSync(".env")) {
  copyFileSync(".env.example", ".env");
  console.log("  Criei o arquivo .env a partir do .env.example.");
}
let env = readFileSync(".env", "utf8");
if (!/^SESSION_SECRET=\S{32,}/m.test(env)) {
  const segredo = randomBytes(32).toString("base64");
  env = /^SESSION_SECRET=.*$/m.test(env)
    ? env.replace(/^SESSION_SECRET=.*$/m, `SESSION_SECRET=${segredo}`)
    : `${env.trimEnd()}\nSESSION_SECRET=${segredo}\n`;
  writeFileSync(".env", env);
  console.log("  Gerei a SESSION_SECRET.");
}
process.loadEnvFile(".env");
const url = process.env.DATABASE_URL ?? "";
if (!url) parar("Falta o DATABASE_URL no arquivo .env. Veja o passo a passo no README (Supabase > Connect > Session pooler).");
if (url.includes("[YOUR-PASSWORD]")) parar("No DATABASE_URL, troque [YOUR-PASSWORD] pela senha do banco do Supabase.");
console.log("  OK.");

// 2. Tabelas
passo(2, "Criando as tabelas no banco");
try {
  rodar("npx drizzle-kit migrate");
} catch {
  parar("Não consegui conectar no banco. Confira o DATABASE_URL (endereço e senha) no .env.");
}

// 3. Dados
passo(3, "Importando os dados da La Tua Boutique");
try {
  rodar("npx tsx scripts/importar-seed.ts");
} catch {
  parar("A importação falhou ou os totais não bateram (veja as mensagens acima).");
}

// 4. Usuário do proprietário
passo(4, "Usuário do proprietário (Stevam Gonçalves)");
const existe = execSync(
  `npx tsx -e "import('./src/db/index.ts').then(async ({db,schema})=>{const {eq}=await import('drizzle-orm');const r=await db.select().from(schema.usuarios).where(eq(schema.usuarios.usuario,'stevam'));console.log(r.length);process.exit(0)})"`,
  { env: process.env },
).toString().trim();
if (existe.endsWith("0")) {
  rodar(`npx tsx scripts/criar-usuario.ts --nome "Stevam Gonçalves" --usuario stevam --papel proprietario`);
} else {
  console.log('  O usuário "stevam" já existe; a senha não foi mexida.');
  console.log('  Para trocar: npm run usuario:criar -- --nome "Stevam Gonçalves" --usuario stevam --papel proprietario');
}

console.log("\n✔ Pronto. Agora rode `npm run dev` e abra http://localhost:3000\n");

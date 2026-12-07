/**
 * Troca o papel de um usuário sem mexer na senha.
 *
 *   npm run usuario:papel -- --usuario stevam --papel proprietario
 *
 * Papéis: proprietario, admin, operador.
 */
import { parseArgs } from "node:util";
import { eq } from "drizzle-orm";
import { db, schema } from "../src/db";

const { values } = parseArgs({ options: { usuario: { type: "string" }, papel: { type: "string" } } });

async function main() {
  const usuario = values.usuario?.trim().toLowerCase();
  const papel = values.papel as "proprietario" | "admin" | "operador";
  if (!usuario) throw new Error("Informe --usuario.");
  if (!["proprietario", "admin", "operador"].includes(papel)) throw new Error("--papel deve ser proprietario, admin ou operador.");
  const feito = await db.update(schema.usuarios).set({ papel })
    .where(eq(schema.usuarios.usuario, usuario)).returning({ nome: schema.usuarios.nome });
  if (!feito.length) throw new Error(`Usuário "${usuario}" não existe.`);
  console.log(`${feito[0].nome} agora é ${papel}.`);
  process.exit(0);
}

main().catch((e) => { console.error(e.message ?? e); process.exit(1); });

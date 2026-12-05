/**
 * Cria ou atualiza um usuário do HUB.
 *
 *   npm run usuario:criar -- --nome "Stevam Gonçalves" --usuario stevam --papel proprietario
 *   npm run usuario:criar -- --usuario fulano --nome "Fulano" --senha "senha-forte"
 *
 * Sem --senha, gera uma senha aleatória e mostra uma vez no terminal.
 * Rodar de novo para o mesmo --usuario troca nome, papel e senha.
 */
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import { db, schema } from "../src/db";
import { gerarHash } from "../src/lib/auth/senha";

const { values } = parseArgs({
  options: {
    nome: { type: "string" },
    usuario: { type: "string" },
    papel: { type: "string", default: "operador" },
    senha: { type: "string" },
  },
});

async function main() {
  const usuario = values.usuario?.trim().toLowerCase();
  if (!usuario || !values.nome) throw new Error("Informe --usuario e --nome.");
  const papel = values.papel as "proprietario" | "admin" | "operador";
  if (!["proprietario", "admin", "operador"].includes(papel)) throw new Error("--papel inválido.");
  const senha = values.senha ?? randomBytes(9).toString("base64url");
  if (senha.length < 8) throw new Error("A senha precisa de pelo menos 8 caracteres.");

  const dados = { nome: values.nome, usuario, papel, senhaHash: await gerarHash(senha), ativo: true };
  await db.insert(schema.usuarios).values(dados)
    .onConflictDoUpdate({ target: schema.usuarios.usuario, set: dados });

  console.log(`Usuário "${usuario}" (${values.nome}, ${papel}) pronto.`);
  if (!values.senha) console.log(`Senha gerada: ${senha}  (anote; ela não fica salva em texto)`);
  process.exit(0);
}

main().catch((e) => { console.error(e.message ?? e); process.exit(1); });

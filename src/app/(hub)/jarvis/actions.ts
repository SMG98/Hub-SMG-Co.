"use server";

import { usuarioAtual } from "@/lib/auth/sessao";
import { testarChave } from "@/modules/jarvis/assistente";
import { apagarChaveAnthropic, salvarChaveAnthropic } from "@/modules/jarvis/chave";

export type EstadoChave = { erro?: string; ok?: boolean };

async function exigirDono() {
  const u = await usuarioAtual();
  if (u.papel !== "proprietario" && u.papel !== "admin") throw new Error("Só o proprietário ou um administrador pode mudar a chave.");
}

/** Guarda a chave da Anthropic (cifrada) depois de conferir que ela funciona. */
export async function salvarChave(_: EstadoChave, form: FormData): Promise<EstadoChave> {
  try { await exigirDono(); } catch (e) { return { erro: (e as Error).message }; }
  const chave = String(form.get("chave") ?? "").trim();
  if (!/^sk-ant-[\w-]{20,}$/.test(chave)) return { erro: "Essa não parece uma chave da Anthropic. Ela começa com sk-ant- e é bem longa." };
  const problema = await testarChave(chave);
  if (problema) return { erro: problema };
  await salvarChaveAnthropic(chave);
  return { ok: true };
}

export async function removerChave() {
  await exigirDono();
  await apagarChaveAnthropic();
}

import Link from "next/link";
import { Suspense } from "react";
import { brl, mesValido, nomeMesTitulo } from "@/lib/formato";
import {
  listarLancamentos, mesesComDados, opcoesDeFiltro, type FiltrosLancamentos,
} from "@/modules/financeiro/consultas";
import { Cartao, Carregando, SemLoja, Titulo } from "../_ui/basicos";
import { contexto } from "../_ui/contexto";
import { TabelaLancamentos } from "../_ui/tabela-lancamentos";

export const metadata = { title: "Lançamentos · HUB SMG & Co." };

export default function Lancamentos(props: PageProps<"/lancamentos">) {
  return (
    <div className="mx-auto max-w-6xl">
      <Titulo titulo="Lançamentos" sub="Tudo o que entrou e saiu, com filtros." />
      <Suspense fallback={<div className="space-y-6"><Carregando altura="h-32" /><Carregando altura="h-96" /></div>}>
        <Lista searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

const uuid = (v: unknown) =>
  typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v) ? v : undefined;

async function Lista({ searchParams }: Pick<PageProps<"/lancamentos">, "searchParams">) {
  const { loja } = await contexto();
  if (!loja) return <SemLoja />;
  const sp = await searchParams;
  const um = (k: string) => (Array.isArray(sp[k]) ? sp[k][0] : sp[k]);

  const filtros: FiltrosLancamentos = {
    mes: mesValido(um("mes")) ? um("mes") : undefined,
    tipo: um("tipo") === "entrada" || um("tipo") === "saida" ? (um("tipo") as "entrada" | "saida") : undefined,
    status: um("status") === "pago" || um("status") === "pendente" ? (um("status") as "pago" | "pendente") : undefined,
    categoriaId: uuid(um("categoria")),
    canalId: uuid(um("canal")),
    contaId: uuid(um("conta")),
    fornecedorId: uuid(um("fornecedor")),
    busca: um("q")?.trim().slice(0, 80) || undefined,
  };

  const [itens, meses, op] = await Promise.all([
    listarLancamentos(loja.id, filtros),
    mesesComDados(loja.id),
    opcoesDeFiltro(loja.id),
  ]);
  const entradas = itens.filter((l) => l.tipo === "entrada").reduce((s, l) => s + l.valor, 0);
  const saidas = itens.filter((l) => l.tipo === "saida").reduce((s, l) => s + l.valor, 0);
  const filtrando = Object.values(filtros).some(Boolean);

  const campo = "h-9 w-full rounded-lg border border-marinho-borda bg-marinho px-2.5 text-sm text-creme outline-none focus:border-nevoa";
  const rotulo = "mb-1 block text-xs text-nevoa/80";

  return (
    <div className="space-y-6">
      <Cartao>
        {/* Formulário simples (GET): os filtros ficam no endereço da página, dá para salvar nos favoritos. */}
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label><span className={rotulo}>Mês</span>
            <select name="mes" defaultValue={filtros.mes ?? ""} className={campo}>
              <option value="">Todos os meses</option>
              {meses.map((m) => <option key={m} value={m}>{nomeMesTitulo(m)}</option>)}
            </select>
          </label>
          <label><span className={rotulo}>Tipo</span>
            <select name="tipo" defaultValue={filtros.tipo ?? ""} className={campo}>
              <option value="">Entradas e saídas</option>
              <option value="entrada">Só entradas</option>
              <option value="saida">Só saídas</option>
            </select>
          </label>
          <label><span className={rotulo}>Situação</span>
            <select name="status" defaultValue={filtros.status ?? ""} className={campo}>
              <option value="">Pagas e a pagar</option>
              <option value="pago">Pagas</option>
              <option value="pendente">A pagar</option>
            </select>
          </label>
          <label><span className={rotulo}>Buscar na descrição</span>
            <input name="q" defaultValue={filtros.busca ?? ""} placeholder="ex.: NORIVA, DAS, frete…" className={campo} />
          </label>
          <label><span className={rotulo}>Categoria (saídas)</span>
            <select name="categoria" defaultValue={filtros.categoriaId ?? ""} className={campo}>
              <option value="">Todas</option>
              {op.categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </label>
          <label><span className={rotulo}>Canal (entradas)</span>
            <select name="canal" defaultValue={filtros.canalId ?? ""} className={campo}>
              <option value="">Todos</option>
              {op.canais.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </label>
          <label><span className={rotulo}>Conta</span>
            <select name="conta" defaultValue={filtros.contaId ?? ""} className={campo}>
              <option value="">Todas</option>
              {op.contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </label>
          <label><span className={rotulo}>Fornecedor</span>
            <select name="fornecedor" defaultValue={filtros.fornecedorId ?? ""} className={campo}>
              <option value="">Todos</option>
              {op.fornecedores.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </label>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
            <button className="h-9 rounded-lg bg-creme px-4 text-sm font-medium text-marinho transition hover:bg-white">Filtrar</button>
            {filtrando && (
              <Link href="/lancamentos" className="flex h-9 items-center rounded-lg border border-marinho-borda px-4 text-sm text-nevoa hover:border-nevoa hover:text-creme">
                Limpar filtros
              </Link>
            )}
          </div>
        </form>
      </Cartao>

      <div className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
        <span><span className="text-nevoa/80">Lançamentos:</span> <b className="tabular-nums">{itens.length}</b></span>
        <span><span className="text-nevoa/80">Entradas:</span> <b className="tabular-nums">{brl(entradas)}</b></span>
        <span><span className="text-nevoa/80">Saídas:</span> <b className="tabular-nums">{brl(saidas)}</b></span>
        <span><span className="text-nevoa/80">Saldo:</span> <b className={`tabular-nums ${entradas - saidas < 0 ? "text-[#f18a59]" : ""}`}>{brl(entradas - saidas)}</b></span>
      </div>

      <Cartao>
        <TabelaLancamentos itens={itens} />
      </Cartao>
    </div>
  );
}

import Link from "next/link";
import { Suspense } from "react";
import { mesValido, nomeMesTitulo } from "@/lib/formato";
import {
  listarLancamentos, mesesComDados, opcoesDeFiltro, type FiltrosLancamentos,
} from "@/modules/financeiro/consultas";
import { IconeBusca, IconeFiltro, IconeLista, IconeX } from "../../_ui/icones";
import { Cartao, Carregando, Indicador, SemLoja, Titulo } from "../_ui/basicos";
import { contexto } from "../_ui/contexto";
import { EditorLancamentos } from "../_ui/editar-lancamento";
import { TabelaLancamentos } from "../_ui/tabela-lancamentos";
import { painelRecorrencias } from "@/modules/financeiro/recorrencias";
import { Abas } from "./abas";
import { NovaRecorrente } from "./nova-recorrente";
import { NovoLancamento } from "./novo-lancamento";
import { Recorrentes } from "./recorrentes";

export const metadata = { title: "Lançamentos · HUB SMG & Co." };

export default function Lancamentos(props: PageProps<"/lancamentos">) {
  return (
    <div className="mx-auto max-w-[1280px]">
      <Titulo sobretitulo="Financeiro · Lançamentos" titulo="Cada" destaque="movimento."
        sub="Tudo o que entrou e saiu da loja, com filtros por mês, tipo, categoria, canal, conta e fornecedor.">
        <Suspense fallback={null}><BotaoNovo /></Suspense>
      </Titulo>
      <Suspense fallback={<div className="space-y-6"><Carregando altura="h-48" /><Carregando altura="h-28" /><Carregando altura="h-96" /></div>}>
        <Conteudo searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function BotaoNovo() {
  const { loja } = await contexto();
  if (!loja) return null;
  return <NovoLancamento opcoes={await opcoesDeFiltro(loja.id)} />;
}

const uuid = (v: unknown) =>
  typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v) ? v : undefined;

type Busca = Record<string, string | string[] | undefined>;

async function Conteudo({ searchParams }: Pick<PageProps<"/lancamentos">, "searchParams">) {
  const { loja } = await contexto();
  if (!loja) return <SemLoja />;
  const sp = await searchParams;
  const painel = await painelRecorrencias(loja.id);
  if (sp.aba === "recorrentes") {
    return (
      <div key="recorrentes">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <Abas atual="recorrentes" qtdRecorrentes={painel.qtdAtivas} />
          <NovaRecorrente opcoes={await opcoesDeFiltro(loja.id)} />
        </div>
        <Recorrentes painel={painel} />
      </div>
    );
  }
  return (
    <div>
      <Abas atual="todos" qtdRecorrentes={painel.qtdAtivas} />
      <Lista lojaId={loja.id} sp={sp} />
    </div>
  );
}

async function Lista({ lojaId, sp }: { lojaId: string; sp: Busca }) {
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
    listarLancamentos(lojaId, filtros),
    mesesComDados(lojaId),
    opcoesDeFiltro(lojaId),
  ]);
  const entradas = itens.filter((l) => l.tipo === "entrada").reduce((s, l) => s + l.valor, 0);
  const saidas = itens.filter((l) => l.tipo === "saida").reduce((s, l) => s + l.valor, 0);
  const filtrando = Object.values(filtros).some(Boolean);

  const campo = "campo h-11 px-3.5 text-sm";
  const rotulo = "mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.18em] text-nevoa/50";

  return (
    <div key={JSON.stringify(filtros)} className="space-y-6">
      <Cartao i={1} titulo="Filtros" sub={filtrando ? "Mostrando só o que bate com os filtros abaixo" : "Mostrando todos os lançamentos"} icone={<IconeFiltro tamanho={16} />}>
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
            <span className="relative block">
              <IconeBusca tamanho={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-nevoa/40" />
              <input name="q" defaultValue={filtros.busca ?? ""} placeholder="ex.: NORIVA, DAS, frete…" className={`${campo} pl-10!`} />
            </span>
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
          <div className="mt-2 flex gap-3 sm:col-span-2 lg:col-span-4">
            <button className="btn-primario h-11 px-6 text-sm"><IconeFiltro tamanho={16} />Aplicar filtros</button>
            {filtrando && (
              <Link href="/lancamentos" className="btn-contorno group/limpar h-11 px-5 text-sm">
                <IconeX tamanho={15} className="transition-transform duration-500 group-hover/limpar:rotate-90" />Limpar filtros
              </Link>
            )}
          </div>
        </form>
      </Cartao>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <Indicador i={2} rotulo="Lançamentos" valor={itens.length} formato="inteiro" detalhe={filtrando ? "com os filtros aplicados" : "no histórico todo"} />
        <Indicador i={3} rotulo="Entradas" valor={entradas} detalhe={<span className="inline-flex items-center gap-1.5"><i className="size-1.5 rounded-full bg-entrada" />tudo o que entrou</span>} />
        <Indicador i={4} rotulo="Saídas" valor={saidas} detalhe={<span className="inline-flex items-center gap-1.5"><i className="size-1.5 rounded-full bg-saida" />pagas e a pagar</span>} />
        <Indicador i={5} rotulo="Saldo" valor={entradas - saidas} negativo={entradas - saidas < 0} detalhe="entradas − saídas" />
      </div>

      <Cartao i={6} titulo="Lançamentos" sub={`${itens.length} encontrado${itens.length === 1 ? "" : "s"}`} icone={<IconeLista tamanho={16} />}>
        <EditorLancamentos opcoes={op}><TabelaLancamentos itens={itens} /></EditorLancamentos>
      </Cartao>
    </div>
  );
}

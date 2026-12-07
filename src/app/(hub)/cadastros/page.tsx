import Link from "next/link";
import { Suspense } from "react";
import { brl, dataBR, mesCurto } from "@/lib/formato";
import { cadastrosComUso } from "@/modules/financeiro/consultas";
import { Cartao, Carregando, SemLoja, Titulo } from "../_ui/basicos";
import { contexto } from "../_ui/contexto";

export const metadata = { title: "Cadastros · HUB SMG & Co." };

export default function Cadastros() {
  return (
    <div className="mx-auto max-w-6xl">
      <Titulo titulo="Cadastros"
        sub="Categorias, canais, contas, fornecedores, produtos e despesas fixas. Por enquanto só para consulta; editar vem na próxima etapa." />
      <Suspense fallback={<div className="grid gap-6 lg:grid-cols-2"><Carregando /><Carregando /><Carregando /><Carregando /></div>}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

type Linha = { id: string; nome: string; qtd: number; total: number; ativo: boolean };

/** Tabela de um cadastro: nome, quantos lançamentos e quanto somam. */
function Lista({ itens, filtro, rotuloTotal = "Total" }: { itens: Linha[]; filtro?: string; rotuloTotal?: string }) {
  return (
    <ul className="divide-y divide-marinho-borda/60 text-sm">
      <li className="flex justify-between pb-2 text-xs uppercase tracking-wider text-nevoa/70">
        <span>Nome</span><span>{rotuloTotal}</span>
      </li>
      {itens.map((i) => {
        const nome = filtro && i.qtd
          ? <Link href={`/lancamentos?${filtro}=${i.id}`} className="hover:underline">{i.nome}</Link>
          : i.nome;
        return (
          <li key={i.id} className={`flex items-baseline justify-between gap-4 py-2 ${i.qtd ? "" : "text-nevoa/50"}`}>
            <span>{nome}{!i.ativo && <span className="ml-2 text-xs">(inativo)</span>}</span>
            <span className="shrink-0 text-right tabular-nums">
              {i.qtd ? <>{brl(i.total)} <span className="ml-1 text-xs text-nevoa/60">{i.qtd}×</span></> : <span className="text-xs">sem uso</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

async function Conteudo() {
  const { loja } = await contexto();
  if (!loja) return <SemLoja />;
  const c = await cadastrosComUso(loja.id);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Cartao titulo="Categorias de saída">
        <Lista itens={c.categorias} filtro="categoria" rotuloTotal="Pago" />
      </Cartao>

      <div className="space-y-6">
        <Cartao titulo="Canais de venda">
          <Lista itens={c.canais} filtro="canal" rotuloTotal="Faturado" />
        </Cartao>
        <Cartao titulo="Fornecedores">
          <Lista itens={c.fornecedores} filtro="fornecedor" rotuloTotal="Pago" />
        </Cartao>
      </div>

      <Cartao titulo="Contas">
        <Lista itens={c.contas} filtro="conta" rotuloTotal="Movimentado" />
      </Cartao>
      <Cartao titulo="Meios de pagamento">
        <Lista itens={c.meios} rotuloTotal="Movimentado" />
      </Cartao>

      <Cartao titulo="Despesas recorrentes" className="lg:col-span-2">
        {c.recorrencias.length ? (
          <ul className="divide-y divide-marinho-borda/60 text-sm">
            {c.recorrencias.map((r) => (
              <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5">
                <span>
                  {r.descricao}
                  <span className="ml-2 text-xs text-nevoa/60">
                    {r.categoria ?? "sem categoria"}
                    {r.inicio && ` · desde ${mesCurto(r.inicio)}`}
                    {r.ultimoMes && ` · último lançado ${mesCurto(r.ultimoMes)}`}
                    {` · ${r.qtd} lançamento${r.qtd === 1 ? "" : "s"}`}
                  </span>
                </span>
                <span className="tabular-nums">{brl(r.valor)}<span className="text-xs text-nevoa/60">/mês</span></span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-nevoa/70">Nenhuma despesa recorrente cadastrada.</p>}
        <p className="mt-3 text-xs text-nevoa/60">
          Vieram do painel antigo pelo que já foi lançado. A Mentoria Max Cazonato é um parcelamento de 10× (começou em ago/26)
          e ainda está marcada como recorrente; dá para acertar quando a edição de cadastros entrar.
        </p>
      </Cartao>

      <Cartao titulo="Produtos (REF)" className="lg:col-span-2">
        <ul className="grid gap-x-8 text-sm sm:grid-cols-2">
          {c.produtos.map((p) => (
            <li key={p.id} className="flex items-baseline justify-between gap-4 border-b border-marinho-borda/60 py-2">
              <Link href={`/lancamentos?q=${encodeURIComponent(p.ref)}`} className="font-medium hover:underline">REF {p.ref}</Link>
              <span className="text-right text-xs text-nevoa/70">
                {p.fornecedores ?? "sem fornecedor"} · {p.qtd} lançamento{p.qtd === 1 ? "" : "s"}
                {p.ultima && ` · último ${dataBR(p.ultima)}`}
              </span>
            </li>
          ))}
        </ul>
      </Cartao>
    </div>
  );
}

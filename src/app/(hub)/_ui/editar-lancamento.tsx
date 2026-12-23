"use client";

import {
  createContext, startTransition, useActionState, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode,
} from "react";
import type { Lancamento } from "@/modules/financeiro/consultas";
import { IconeCheck, IconeLapis } from "../../_ui/icones";
import { Aviso, Erro, Janela, useJanela } from "../fornecedores/_ui/janela";
import { atualizarLancamento, type EstadoEdicao } from "../lancamentos/actions";
import { CamposLancamento, type OpcoesLancamento, type TipoLancamento } from "../lancamentos/campos-lancamento";

const Editor = createContext<((l: Lancamento) => void) | null>(null);

/** Envolve a página que tem listas de lançamentos: uma janela de edição só, aberta pelo lápis de cada linha. */
export function EditorLancamentos({ opcoes, children }: { opcoes: OpcoesLancamento; children: ReactNode }) {
  const { ref, fechando, abrir, fechar } = useJanela();
  // `vez` muda a cada abertura, para o formulário nascer de novo com os dados da linha.
  const [aberto, setAberto] = useState<{ vez: number; lancamento: Lancamento } | null>(null);
  const [aviso, setAviso] = useState<{ chave: number; texto: string }>();

  function editar(lancamento: Lancamento) {
    setAberto((a) => ({ vez: (a?.vez ?? 0) + 1, lancamento }));
    abrir();
  }

  return (
    <Editor value={editar}>
      {children}
      <Janela refJanela={ref} fechando={fechando} fechar={fechar}
        sobretitulo="Editar lançamento" titulo="Corrigir" destaque="lançamento." idTitulo="editar-lancamento-titulo">
        {aberto && (
          <Formulario key={aberto.vez} lancamento={aberto.lancamento} opcoes={opcoes} fechar={fechar}
            aoSalvar={(texto) => { setAviso((a) => ({ chave: (a?.chave ?? 0) + 1, texto })); fechar(); }} />
        )}
      </Janela>
      <Aviso chave={aviso?.chave} texto={aviso?.texto} />
    </Editor>
  );
}

function Formulario({ lancamento, opcoes, fechar, aoSalvar }: {
  lancamento: Lancamento; opcoes: OpcoesLancamento; fechar: () => void; aoSalvar: (texto: string) => void;
}) {
  const valorRef = useRef<HTMLInputElement>(null);
  const [tipo, setTipo] = useState<TipoLancamento>(lancamento.tipo);
  const [data, setData] = useState(lancamento.data);
  const [estado, acao, salvando] = useActionState<EstadoEdicao, FormData>(async (anterior, dados) => {
    const r = await atualizarLancamento(anterior, dados);
    if (r.ok) aoSalvar(r.ok);
    return r;
  }, {});

  useEffect(() => { valorRef.current?.focus(); }, []);

  function enviar(e: FormEvent<HTMLFormElement>) {
    // Enviado à mão para o formulário não se apagar quando der erro.
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    startTransition(() => acao(dados));
  }

  return (
    <form onSubmit={enviar}>
      <input type="hidden" name="id" value={lancamento.id} />
      <CamposLancamento opcoes={opcoes} tipo={tipo} setTipo={setTipo} data={data} setData={setData}
        valorRef={valorRef} inicial={lancamento} />
      <Erro texto={salvando ? undefined : estado.erro} />
      <div className="mt-7 flex flex-wrap items-center justify-end gap-3">
        <button type="button" onClick={fechar} className="btn-contorno h-11 px-5 text-sm">Cancelar</button>
        <button disabled={salvando || !!estado.ok} className="btn-primario h-11 px-6 text-sm">
          {salvando ? "Salvando…" : <><IconeCheck tamanho={16} />Salvar alterações</>}
        </button>
      </div>
    </form>
  );
}

/** Lápis no fim de cada linha da lista. */
export function BotaoEditar({ lancamento }: { lancamento: Lancamento }) {
  const editar = useContext(Editor);
  if (!editar) return null;
  return (
    <button type="button" onClick={() => editar(lancamento)} title="Editar"
      aria-label={`Editar ${lancamento.descricao || "lançamento"}`}
      className="group/lapis inline-flex size-8 items-center justify-center rounded-full text-nevoa/55 ring-1 ring-white/10 transition hover:bg-champanhe/10 hover:text-champanhe-claro hover:ring-champanhe/50">
      <IconeLapis tamanho={14} className="transition-transform duration-300 group-hover/lapis:-rotate-12 group-hover/lapis:scale-110" />
    </button>
  );
}

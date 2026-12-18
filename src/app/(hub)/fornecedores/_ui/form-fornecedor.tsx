"use client";

import { startTransition, useActionState, useRef, type FormEvent } from "react";
import { IconeCheck, IconeFornecedores, IconeMais } from "../../../_ui/icones";
import { salvarCadastroFornecedor, type EstadoFornecedor } from "../actions";
import { Aviso, campo, Erro, Janela, rotulo, useJanela } from "./janela";

type Fornecedor = { id: string; nome: string; cidade: string | null; contato: string | null; obs: string | null; ativo: boolean };

/** "Novo fornecedor" (sem `fornecedor`) ou "Editar" (com). */
export function FormFornecedor({ fornecedor }: { fornecedor?: Fornecedor }) {
  const { ref: refJanela, fechando, abrir: abrirJanela, fechar } = useJanela();
  const formRef = useRef<HTMLFormElement>(null);
  const editando = !!fornecedor;
  const [estado, acao, salvando] = useActionState<EstadoFornecedor, FormData>(async (anterior, dados) => {
    const r = await salvarCadastroFornecedor(anterior, dados);
    if (r.salvos) {
      if (!editando) formRef.current?.reset();
      fechar();
    }
    return r;
  }, {});

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    startTransition(() => acao(dados));
  }

  return (
    <>
      <button type="button" onClick={abrirJanela} className="btn-contorno group/forn h-11 px-5 text-sm">
        {editando
          ? <><IconeFornecedores tamanho={16} className="transition-transform duration-500 group-hover/forn:translate-x-0.5" />Editar cadastro</>
          : <><IconeMais tamanho={16} className="transition-transform duration-500 group-hover/forn:rotate-90" />Novo fornecedor</>}
      </button>

      <Janela refJanela={refJanela} fechando={fechando} fechar={fechar} sobretitulo={editando ? "Fornecedores · Editar" : "Fornecedores · Cadastro"}
        titulo={editando ? "Editar" : "Novo"} destaque="fornecedor." idTitulo={`form-fornecedor-${fornecedor?.id ?? "novo"}`}>
        <form ref={formRef} onSubmit={enviar} className="grid gap-4 sm:grid-cols-2">
          {editando && <input type="hidden" name="id" value={fornecedor.id} />}
          {editando && <input type="hidden" name="temAtivo" value="1" />}
          <label className="sm:col-span-2"><span className={rotulo}>Nome</span>
            <input name="nome" required maxLength={120} autoComplete="off" defaultValue={fornecedor?.nome} className={campo}
              placeholder="ex.: Jean | Nova Serrana" />
          </label>
          <label><span className={rotulo}>Cidade</span>
            <input name="cidade" maxLength={120} autoComplete="off" defaultValue={fornecedor?.cidade ?? ""} className={campo} placeholder="ex.: Nova Serrana/MG" />
          </label>
          <label><span className={rotulo}>Contato</span>
            <input name="contato" maxLength={200} autoComplete="off" defaultValue={fornecedor?.contato ?? ""} className={campo} placeholder="WhatsApp, e-mail ou PIX" />
          </label>
          <label className="sm:col-span-2"><span className={rotulo}>Observação</span>
            <textarea name="obs" rows={3} maxLength={1000} defaultValue={fornecedor?.obs ?? ""} className="campo px-3.5 py-2.5 text-sm"
              placeholder="Prazo de entrega, condições de pagamento, pedido mínimo…" />
          </label>
          {editando && (
            <label className="flex items-center gap-3 text-sm text-nevoa/80 sm:col-span-2">
              <input type="checkbox" name="ativo" defaultChecked={fornecedor.ativo} className="size-4 accent-[#d8bd8a]" />
              Fornecedor ativo (desmarque se não compra mais dele; o histórico continua)
            </label>
          )}
          <div className="sm:col-span-2">
            {!salvando && <Erro texto={estado.erro} />}
            <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
              <button type="button" onClick={fechar} className="btn-contorno h-11 px-5 text-sm">Cancelar</button>
              <button disabled={salvando} className="btn-primario h-11 px-6 text-sm">
                {salvando ? "Salvando…" : <><IconeCheck tamanho={16} />{editando ? "Salvar alterações" : "Cadastrar"}</>}
              </button>
            </div>
          </div>
        </form>
      </Janela>
      <Aviso chave={estado.salvos} texto={estado.resumo} />
    </>
  );
}

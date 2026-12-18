"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { IconeAtualizar } from "../../_ui/icones";

const INTERVALO = 30_000;

type Resposta = { novos: number; atualizados: number; pendente: boolean; lidos: number; erro?: string; custos?: boolean };

export type FonteAoVivo = { url: string; nome: string };

/**
 * Mantém os números em tempo real: a cada 30 segundos pede ao servidor para buscar
 * nos canais conectados (Mercado Livre, Shopee) o que mudou e, se veio algo, redesenha a página.
 * Na carga inicial, emenda um lote no outro até trazer todo o histórico.
 * Com a aba escondida, para (e retoma ao voltar).
 */
export function AoVivo({ ultimaSync, fontes: recebidas }: { ultimaSync: string | null; fontes: FonteAoVivo[] }) {
  const router = useRouter();
  // A lista chega nova a cada refresh da página; pelo conteúdo, o relógio de 30s não reinicia.
  const chave = JSON.stringify(recebidas);
  const fontes = useMemo(() => JSON.parse(chave) as FonteAoVivo[], [chave]);
  const [rodando, setRodando] = useState(false);
  const [quando, setQuando] = useState<number | null>(ultimaSync ? Date.parse(ultimaSync) : null);
  // Começa igual ao servidor (evita diferença na hidratação); o relógio anda depois.
  const [agora, setAgora] = useState(() => (ultimaSync ? Date.parse(ultimaSync) : 0));
  const [erro, setErro] = useState<string | null>(null);
  const [novidade, setNovidade] = useState(0);
  const ocupado = useRef(false);

  const sincronizar = useCallback(async () => {
    if (ocupado.current) return;
    ocupado.current = true;
    setRodando(true);
    try {
      // Os canais andam em paralelo; cada um emenda os lotes da própria carga inicial.
      const erros = await Promise.all(fontes.map(async ({ url, nome }) => {
        for (let lote = 0; lote < 200; lote++) {
          const r = await fetch(url, { method: "POST" });
          if (r.status === 401) { router.push("/login"); return null; }
          const d: Resposta = await r.json();
          if (d.novos || d.atualizados || d.custos) {
            if (d.novos) setNovidade((n) => n + d.novos);
            router.refresh();
          }
          if (d.erro) return fontes.length > 1 ? `${nome}: ${d.erro}` : d.erro;
          if (!d.pendente) break;
        }
        return null;
      }));
      setErro(erros.filter(Boolean).join(" · ") || null);
      setQuando(Date.now());
    } catch {
      setErro("Sem conexão com o servidor do HUB.");
    } finally {
      ocupado.current = false;
      setRodando(false);
    }
  }, [router, fontes]);

  useEffect(() => {
    const primeira = setTimeout(() => void sincronizar(), 0);
    const t = setInterval(() => { if (document.visibilityState === "visible") void sincronizar(); }, INTERVALO);
    const relogio = setInterval(() => setAgora(Date.now()), 1000);
    const voltou = () => { if (document.visibilityState === "visible") void sincronizar(); };
    document.addEventListener("visibilitychange", voltou);
    return () => { clearTimeout(primeira); clearInterval(t); clearInterval(relogio); document.removeEventListener("visibilitychange", voltou); };
  }, [sincronizar]);

  useEffect(() => {
    if (!novidade) return;
    const t = setTimeout(() => setNovidade(0), 6000);
    return () => clearTimeout(t);
  }, [novidade]);

  const seg = quando ? Math.max(0, Math.round((agora - quando) / 1000)) : null;
  const texto = rodando ? (fontes.length === 1 ? `Buscando ${fontes[0].nome === "Shopee" ? "na" : "no"} ${fontes[0].nome}…` : "Buscando nos canais…")
    : seg === null ? "Aguardando a primeira leitura"
    : seg < 5 ? "Atualizado agora"
    : seg < 60 ? `Atualizado há ${seg}s`
    : `Atualizado há ${Math.floor(seg / 60)} min`;

  return (
    <div className="flex flex-wrap items-center gap-3">
      {novidade > 0 && (
        <span className="entra rounded-full bg-entrada/15 px-3 py-1 text-xs font-medium text-[#9cc8f6] ring-1 ring-entrada/30">
          + {novidade} venda{novidade === 1 ? "" : "s"} nova{novidade === 1 ? "" : "s"}
        </span>
      )}
      <span className={`flex items-center gap-2.5 rounded-full border px-3.5 py-1.5 text-xs ${
        erro ? "border-negativo/30 bg-negativo/10 text-negativo" : "border-white/[0.08] bg-abismo/40 text-nevoa/80"}`}
        title={erro ?? "Os números se atualizam sozinhos a cada 30 segundos"}>
        <span className="relative flex size-2">
          {!erro && <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400/70" />}
          <span className={`relative inline-flex size-2 rounded-full ${erro ? "bg-negativo" : "bg-emerald-400"}`} />
        </span>
        <b className="font-semibold uppercase tracking-[0.2em] text-[10px]">{erro ? "Falhou" : "Ao vivo"}</b>
        <span className="tabular-nums">{erro ? "tentando de novo em 30s" : texto}</span>
      </span>
      <button onClick={() => void sincronizar()} disabled={rodando} title="Atualizar agora" aria-label="Atualizar agora"
        className="btn-contorno size-9 disabled:opacity-60">
        <IconeAtualizar tamanho={15} className={rodando ? "animate-spin" : ""} />
      </button>
    </div>
  );
}

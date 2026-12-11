/**
 * Copia os arquivos da voz neural do Jarvis (Piper, roda no navegador) para public/voz/,
 * para o HUB servir tudo sozinho, sem depender de CDN. Roda sozinho no `npm install`.
 * O modelo da voz (~60 MB) é baixado pelo navegador na primeira vez e fica guardado nele.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const destino = "public/voz";
mkdirSync(destino, { recursive: true });

const fontes = [
  ["node_modules/onnxruntime-web/dist", (f) => /^ort-wasm.*\.wasm$/.test(f) && !/jsep|training/.test(f)],
  ["node_modules/@diffusionstudio/piper-wasm/build", (f) => /^piper_phonemize\.(wasm|data)$/.test(f)],
];

let copiados = 0;
for (const [pasta, filtro] of fontes) {
  if (!existsSync(pasta)) continue;
  for (const f of readdirSync(pasta).filter(filtro)) {
    const de = join(pasta, f), para = join(destino, f);
    if (existsSync(para) && statSync(para).size === statSync(de).size) continue;
    copyFileSync(de, para);
    copiados++;
  }
}
if (copiados) console.log(`Voz do Jarvis: ${copiados} arquivo(s) preparados em ${destino}/`);

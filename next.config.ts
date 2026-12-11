import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  devIndicators: { position: "bottom-right" },
  partialPrefetching: true,
  turbopack: {
    // A voz neural do Jarvis (Piper/Emscripten) cita módulos do Node que não existem no navegador.
    resolveAlias: {
      fs: { browser: "./src/lib/vazio/index.ts" },
      path: { browser: "./src/lib/vazio/index.ts" },
      crypto: { browser: "./src/lib/vazio/index.ts" },
    },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

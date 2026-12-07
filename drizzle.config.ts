import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

// drizzle-kit não lê o .env sozinho.
if (existsSync(".env")) {
  try {
    process.loadEnvFile(".env");
  } catch {
    /* .env ilegível: o npm run setup recria */
  }
}

let url = process.env.DATABASE_URL ?? "";
// Fora do computador local (ex.: Supabase), conexão sempre com SSL.
if (url && !/@(localhost|127\.0\.0\.1)[:/]/.test(url) && !url.includes("sslmode="))
  url += (url.includes("?") ? "&" : "?") + "sslmode=require";

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url },
});

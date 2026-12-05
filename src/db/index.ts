import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL não definida (veja .env.example)");

const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);

// `prepare: false` é exigido pelo pooler do Supabase. Fora do computador local, sempre SSL.
const client = postgres(url, { prepare: false, ssl: local ? false : "require" });

export const db = drizzle(client, { schema });
export { schema };

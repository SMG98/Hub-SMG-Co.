import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL não definida (veja .env.example)");

// `prepare: false` é exigido pelo pooler do Supabase (modo transaction).
const client = postgres(url, { prepare: false });

export const db = drizzle(client, { schema });
export { schema };

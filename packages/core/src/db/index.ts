import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.js";

export * from "./schema.js";

export type TemperDatabase = ReturnType<typeof drizzle<typeof schema>>;

let cachedDb: TemperDatabase | null = null;

export function getDb(env: Record<string, string | undefined> = process.env): TemperDatabase | null {
  const connectionString = env.DATABASE_URL?.trim();
  if (!connectionString) {
    return null;
  }
  if (!cachedDb) {
    const sql = postgres(connectionString, { max: 5 });
    cachedDb = drizzle(sql, { schema });
  }
  return cachedDb;
}

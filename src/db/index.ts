import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

// Viens savienojumu baseins visai lietotnei (izstrādē saglabājas starp karstajām pārlādēm)
const globalForDb = globalThis as unknown as { pgPool?: Pool };

export const pool =
  globalForDb.pgPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    max: Number(process.env.DB_POOL_MAX ?? 20), // 2026-12-19: 10 nepietika (fona darbi + apmeklētāji → „timeout exceeded when trying to connect”)
    // Īss savienojuma timeout, lai īslaicīgs DB pārtraukums neapturētu
    // pieprasījumu uz nenoteiktu laiku; kļūda tiek apstrādāta, nevis karājas.
    connectionTimeoutMillis: Number(process.env.DB_CONNECT_TIMEOUT_MS ?? 5_000),
    idleTimeoutMillis: Number(process.env.DB_IDLE_TIMEOUT_MS ?? 30_000),
    // neviens vaicājums nedrīkst aizņemt savienojumu minūtēm (2026-12-19: skaitītāji gaidīja diskam 100–170 s)
    options: `-c statement_timeout=${Number(process.env.DB_STATEMENT_TIMEOUT_MS ?? 60_000)}`,
  });

// Neļaut neapstrādātai pool kļūdai nogāzt procesu — kļūdu pieraksta,
// un nākamais pieprasījums mēģina vēlreiz ar jaunu savienojumu.
pool.on("error", (err) => {
  console.error("[db] pool error (connection will be retried on next query):", err);
});

/** Vai kļūda izskatās pēc īslaicīga DB savienojuma pārtraukuma? */
const isTransientDbError = (err: unknown) => {
  const code = (err as { code?: string })?.code;
  const message = err instanceof Error ? err.message : String(err ?? "");
  return (
    code === "ECONNRESET" ||
    code === "ECONNREFUSED" ||
    code === "ETIMEDOUT" ||
    code === "ENOTFOUND" ||
    /terminating connection|connection terminated|Connection terminated|server closed the connection|database .* is not available/i.test(message)
  );
};

/**
 * Izpilda DB darbību ar līdz 3 mēģinājumiem īslaicīgu savienojuma
 * kļūdu gadījumā (piem., Render DB īslaicīgi nav pieejama).
 * Neatkārto kļūdas, kas nav saistītas ar savienojumu.
 */
export async function withDbRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (!isTransientDbError(err) || i === attempts - 1) throw err;
      await new Promise((r) => setTimeout(r, 300 * 2 ** i));
    }
  }
  throw lastError;
}

if (process.env.NODE_ENV !== "production") globalForDb.pgPool = pool;

export const db = drizzle(pool, { schema });
export { schema };

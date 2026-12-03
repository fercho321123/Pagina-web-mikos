import { Pool, type PoolClient, type QueryResultRow } from "pg";

const g = globalThis as unknown as { __mikosPool?: Pool };

export function pool(): Pool {
  if (!g.__mikosPool) {
    if (!process.env.DATABASE_URL) throw new Error("Falta la variable DATABASE_URL");
    const p = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 5,                         // en Neon usa la cadena "pooled": soporta muchas conexiones
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000, // Neon puede tardar ~1 s en "despertar" tras inactividad
    });
    p.on("error", (e) => console.error("[pg pool]", e.message));
    g.__mikosPool = p;
  }
  return g.__mikosPool;
}

export async function q<T extends QueryResultRow = any>(text: string, params?: unknown[]): Promise<T[]> {
  return (await pool().query<T>(text, params as any[])).rows;
}

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool().connect();
  try {
    await c.query("begin");
    const out = await fn(c);
    await c.query("commit");
    return out;
  } catch (e) {
    try { await c.query("rollback"); } catch {}
    throw e;
  } finally {
    c.release();
  }
}

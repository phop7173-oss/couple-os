import { Pool } from "pg";
import { parseDatabaseUrl, type DatabaseConnectionConfig } from "./config";

export type DatabaseClient = { pool: Pool | null };

export type DatabaseStatus = "ok" | "not_configured" | "unavailable";

/**
 * Structural subset of the `pg` pool used by `checkDatabaseStatus`, so the
 * health probe can be tested with a fake without spinning up a database.
 */
export interface Queryable {
  query(sql: string): Promise<{ rowCount: number | null }>;
}

/**
 * Creates a lazy `pg` pool from a connection string.
 *
 * When no connection string is provided, the client is `{ pool: null }`.
 * It never throws at import time and never fabricates connectivity; the
 * server surfaces the true state through /health.
 */
export function createDatabaseClient(databaseUrl: string | undefined): DatabaseClient {
  const config = parseDatabaseUrl(databaseUrl);
  if (config === null) {
    return { pool: null };
  }
  return { pool: new Pool(poolConfig(config)) };
}

function poolConfig(config: DatabaseConnectionConfig) {
  return {
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.user || undefined,
    password: config.password ?? undefined,
    ssl: config.ssl ? true : undefined,
  };
}

/**
 * Probes database connectivity and reports the honest status:
 * `ok`, `not_configured`, or `unavailable`. Never fakes success.
 */
export async function checkDatabaseStatus(client: { pool: Queryable | null }): Promise<DatabaseStatus> {
  if (client.pool === null) {
    return "not_configured";
  }
  try {
    const result = await client.pool.query("SELECT 1");
    return result.rowCount === 1 ? "ok" : "unavailable";
  } catch {
    return "unavailable";
  }
}
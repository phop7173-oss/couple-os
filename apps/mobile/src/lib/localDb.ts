import * as SQLite from "expo-sqlite";

/**
 * Milestone 1 local SQLite foundation.
 *
 * Schema + migrations + outbox/inbox only, per the roadmap: later
 * milestones (reliable messaging, shared state) build on these tables.
 * No message/state sync logic lives here yet, and no secrets are stored —
 * tokens and device private keys belong in SecureStore.
 *
 * Migrations are versioned with `PRAGMA user_version` and applied in
 * order inside transactions, so an app upgrade never half-migrates.
 */

export interface SqlExecutor {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params?: unknown[]): Promise<unknown>;
  getFirstAsync<T>(sql: string, params?: unknown[]): Promise<T | null>;
  getAllAsync<T>(sql: string, params?: unknown[]): Promise<T[]>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}

export const LOCAL_DB_MIGRATIONS: readonly string[] = [
  // v1 — outbox/inbox + caches
  `
  CREATE TABLE IF NOT EXISTS outbox (
    id TEXT PRIMARY KEY NOT NULL,
    kind TEXT NOT NULL,
    payload TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    attempts INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS outbox_status_idx ON outbox (status, created_at);
  CREATE TABLE IF NOT EXISTS inbox (
    id TEXT PRIMARY KEY NOT NULL,
    kind TEXT NOT NULL,
    payload TEXT NOT NULL,
    received_at TEXT NOT NULL,
    processed_at TEXT
  );
  CREATE INDEX IF NOT EXISTS inbox_unprocessed_idx ON inbox (processed_at, received_at);
  CREATE TABLE IF NOT EXISTS couple_cache (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    payload TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS profile_cache (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    payload TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  `,
  // v2 — small key/value state (Milestone 2: couple event log lastSeq).
  // Non-secret sync cursors only; tokens/keys stay in SecureStore.
  `
  CREATE TABLE IF NOT EXISTS kv (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  `,
];

export async function migrateLocalDb(db: SqlExecutor): Promise<number> {
  const row = await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version");
  let version = row?.user_version ?? 0;
  while (version < LOCAL_DB_MIGRATIONS.length) {
    const sql = LOCAL_DB_MIGRATIONS[version] as string;
    const next = version + 1;
    await db.withTransactionAsync(async () => {
      await db.execAsync(sql);
      await db.execAsync(`PRAGMA user_version = ${next}`);
    });
    version = next;
  }
  return version;
}

export interface OutboxEntry {
  id: string;
  kind: string;
  payload: string;
  status: string;
  attempts: number;
  createdAt: string;
}

export class LocalDb {
  constructor(private readonly db: SqlExecutor) {}

  static async open(): Promise<LocalDb> {
    const database = await SQLite.openDatabaseAsync("couple-os.db");
    const local = new LocalDb(database as unknown as SqlExecutor);
    await migrateLocalDb(local.db);
    return local;
  }

  async enqueueOutbox(entry: { id: string; kind: string; payload: unknown }): Promise<void> {
    const now = new Date().toISOString();
    await this.db.runAsync(
      "INSERT OR REPLACE INTO outbox (id, kind, payload, status, attempts, created_at, updated_at) VALUES (?, ?, ?, 'pending', 0, ?, ?)",
      [entry.id, entry.kind, JSON.stringify(entry.payload), now, now],
    );
  }

  async pendingOutbox(limit = 50): Promise<OutboxEntry[]> {
    const rows = await this.db.getAllAsync<{
      id: string;
      kind: string;
      payload: string;
      status: string;
      attempts: number;
      created_at: string;
    }>(
      "SELECT id, kind, payload, status, attempts, created_at FROM outbox WHERE status = 'pending' ORDER BY created_at ASC LIMIT ?",
      [limit],
    );
    return rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      payload: row.payload,
      status: row.status,
      attempts: row.attempts,
      createdAt: row.created_at,
    }));
  }

  async markOutboxSent(id: string): Promise<void> {
    await this.db.runAsync("UPDATE outbox SET status = 'sent', updated_at = ? WHERE id = ?", [
      new Date().toISOString(),
      id,
    ]);
  }

  async recordInbox(entry: { id: string; kind: string; payload: unknown }): Promise<void> {
    await this.db.runAsync(
      "INSERT OR IGNORE INTO inbox (id, kind, payload, received_at) VALUES (?, ?, ?, ?)",
      [entry.id, entry.kind, JSON.stringify(entry.payload), new Date().toISOString()],
    );
  }

  async cacheCouple(payload: unknown): Promise<void> {
    await this.db.runAsync(
      "INSERT OR REPLACE INTO couple_cache (id, payload, updated_at) VALUES (1, ?, ?)",
      [JSON.stringify(payload), new Date().toISOString()],
    );
  }

  async cachedCouple<T>(): Promise<T | null> {
    const row = await this.db.getFirstAsync<{ payload: string }>(
      "SELECT payload FROM couple_cache WHERE id = 1",
    );
    return row === null ? null : (JSON.parse(row.payload) as T);
  }

  async getKv(key: string): Promise<string | null> {
    const row = await this.db.getFirstAsync<{ value: string }>(
      "SELECT value FROM kv WHERE key = ?",
      [key],
    );
    return row === null ? null : row.value;
  }

  async setKv(key: string, value: string): Promise<void> {
    await this.db.runAsync(
      "INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)",
      [key, value, new Date().toISOString()],
    );
  }

  async clearCaches(): Promise<void> {
    await this.db.execAsync("DELETE FROM couple_cache; DELETE FROM profile_cache;");
  }
}

let sharedLocalDb: Promise<LocalDb> | null = null;

/** Lazily opens (and migrates) the shared local database. */
export function getLocalDb(): Promise<LocalDb> {
  sharedLocalDb ??= LocalDb.open();
  return sharedLocalDb;
}

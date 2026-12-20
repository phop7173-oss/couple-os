import { describe, expect, it } from "vitest";
import { LOCAL_DB_MIGRATIONS, LocalDb, migrateLocalDb, type SqlExecutor } from "./localDb";

/** Minimal fake executor recording statements and user_version. */
function fakeDb(initialVersion = 0) {
  const state = {
    version: initialVersion,
    statements: [] as string[],
    outbox: [] as Record<string, unknown>[],
  };
  const db: SqlExecutor = {
    async execAsync(sql: string) {
      state.statements.push(sql);
      const match = /PRAGMA user_version = (\d+)/.exec(sql);
      if (match) {
        state.version = Number(match[1]);
      }
    },
    async runAsync(sql: string, params: unknown[] = []) {
      state.statements.push(sql);
      if (sql.startsWith("INSERT OR REPLACE INTO outbox")) {
        state.outbox.push({
          id: params[0],
          kind: params[1],
          payload: params[2],
          status: "pending",
          attempts: 0,
          created_at: params[3],
        });
      }
      return undefined;
    },
    async getFirstAsync<T>(sql: string): Promise<T | null> {
      if (sql.includes("PRAGMA user_version")) {
        return { user_version: state.version } as T;
      }
      return null;
    },
    async getAllAsync<T>(): Promise<T[]> {
      return state.outbox as T[];
    },
    async withTransactionAsync(task: () => Promise<void>) {
      await task();
    },
  };
  return { db, state };
}

describe("local SQLite foundation", () => {
  it("migrates a fresh database to the latest version, idempotently", async () => {
    const { db, state } = fakeDb();
    const version = await migrateLocalDb(db);
    expect(version).toBe(LOCAL_DB_MIGRATIONS.length);
    expect(state.statements.join("\n")).toContain("CREATE TABLE IF NOT EXISTS outbox");
    expect(state.statements.join("\n")).toContain("CREATE TABLE IF NOT EXISTS inbox");
    const again = await migrateLocalDb(db);
    expect(again).toBe(LOCAL_DB_MIGRATIONS.length);
  });

  it("enqueues and lists pending outbox entries", async () => {
    const { db } = fakeDb();
    const local = new LocalDb(db);
    await local.enqueueOutbox({ id: "out-1", kind: "test", payload: { hello: "world" } });
    const pending = await local.pendingOutbox();
    expect(pending).toHaveLength(1);
    expect(pending[0]?.kind).toBe("test");
    expect(JSON.parse(pending[0]?.payload ?? "{}")).toEqual({ hello: "world" });
  });
});

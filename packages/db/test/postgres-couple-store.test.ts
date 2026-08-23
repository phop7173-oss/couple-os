import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { PostgresCoupleStore } from "../src/couples/postgres";
import { UserAlreadyInCoupleError } from "../src/couples/store";

/**
 * Live PostgreSQL couple store test. Exercised during local verification and
 * CI whenever TEST_DATABASE_URL points at a disposable database (e.g.
 * `couple_os_test`). Skipped when no database is available so the suite still
 * passes on machines without PostgreSQL.
 */
const databaseUrl = process.env.TEST_DATABASE_URL;
const hasDatabase = databaseUrl !== undefined && databaseUrl !== "";

describe.skipIf(!hasDatabase)("PostgresCoupleStore (live PostgreSQL)", () => {
  let pool: Pool;
  let store: PostgresCoupleStore;

  beforeAll(async () => {
    pool = new Pool({ connectionString: databaseUrl });
    const db = drizzle(pool);
    await migrate(db, {
      migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)),
    });
    await pool.query("DELETE FROM couples");
    store = new PostgresCoupleStore(pool);
  });

  afterAll(async () => {
    await pool.query("DELETE FROM couples");
    await pool.end();
  });

  it("creates a couple that survives a new store instance (durable persistence)", async () => {
    const created = await store.create({
      id: "postgres-couple-001",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });
    expect(created.partnerAId).toBe("user-alpha-01");

    const freshStore = new PostgresCoupleStore(pool);
    const fetched = await freshStore.getById("postgres-couple-001");
    expect(fetched?.partnerAId).toBe("user-alpha-01");
    expect(fetched?.partnerBId).toBe("user-bravo-01");
  });

  it("resolves the couple for either member across store instances", async () => {
    const freshStore = new PostgresCoupleStore(pool);
    expect((await freshStore.getForUser("user-alpha-01"))?.id).toBe("postgres-couple-001");
    expect((await freshStore.getForUser("user-bravo-01"))?.id).toBe("postgres-couple-001");
    expect(await freshStore.getForUser("user-other-01")).toBeNull();
  });

  it("enforces one couple per user", async () => {
    await expect(
      store.create({
        id: "postgres-couple-002",
        partnerAId: "user-alpha-01",
        partnerBId: "user-other-01",
      }),
    ).rejects.toBeInstanceOf(UserAlreadyInCoupleError);
    await expect(
      store.create({
        id: "postgres-couple-003",
        partnerAId: "user-other-01",
        partnerBId: "user-bravo-01",
      }),
    ).rejects.toBeInstanceOf(UserAlreadyInCoupleError);
  });

  it("reports membership only for the two partners and null for missing couples", async () => {
    expect(await store.isMember({ id: "postgres-couple-001", userId: "user-alpha-01" })).toBe(true);
    expect(await store.isMember({ id: "postgres-couple-001", userId: "user-bravo-01" })).toBe(true);
    expect(await store.isMember({ id: "postgres-couple-001", userId: "user-other-01" })).toBe(false);
    expect(await store.getById("no-such-couple")).toBeNull();
  });
});
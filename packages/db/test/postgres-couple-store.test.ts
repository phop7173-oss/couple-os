import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { deriveCoupleStatus } from "@couple-os/shared";
import { PostgresCoupleStore } from "../src/couples/postgres";
import { NotCoupleMemberError, UserAlreadyInCoupleError } from "../src/couples/store";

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
      confirmedBy: "A",
    });
    expect(created.partnerAId).toBe("user-alpha-01");

    const freshStore = new PostgresCoupleStore(pool);
    const fetched = await freshStore.getById("postgres-couple-001");
    expect(fetched?.partnerAId).toBe("user-alpha-01");
    expect(fetched?.partnerBId).toBe("user-bravo-01");
  });

  it("starts PENDING and persists the lifecycle across store instances", async () => {
    const freshStore = new PostgresCoupleStore(pool);
    const pending = await freshStore.getById("postgres-couple-001");
    expect(pending?.aConfirmed).toBe(true);
    expect(pending?.bConfirmed).toBe(false);
    expect(deriveCoupleStatus(pending!.aConfirmed, pending!.bConfirmed)).toBe("PENDING");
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
        confirmedBy: "A",
      }),
    ).rejects.toBeInstanceOf(UserAlreadyInCoupleError);
    await expect(
      store.create({
        id: "postgres-couple-003",
        partnerAId: "user-other-01",
        partnerBId: "user-bravo-01",
        confirmedBy: "A",
      }),
    ).rejects.toBeInstanceOf(UserAlreadyInCoupleError);
  });

  it("reports membership only for the two partners and null for missing couples", async () => {
    expect(await store.isMember({ id: "postgres-couple-001", userId: "user-alpha-01" })).toBe(true);
    expect(await store.isMember({ id: "postgres-couple-001", userId: "user-bravo-01" })).toBe(true);
    expect(await store.isMember({ id: "postgres-couple-001", userId: "user-other-01" })).toBe(false);
    expect(await store.getById("no-such-couple")).toBeNull();
  });

  it("activates membership when the invited partner confirms (durable accept)", async () => {
    const accepted = await store.confirmMembership({
      id: "postgres-couple-001",
      userId: "user-bravo-01",
    });
    expect(deriveCoupleStatus(accepted.aConfirmed, accepted.bConfirmed)).toBe("ACTIVE");

    // The acceptance survives a brand-new store instance.
    const freshStore = new PostgresCoupleStore(pool);
    const fetched = await freshStore.getById("postgres-couple-001");
    expect(deriveCoupleStatus(fetched!.aConfirmed, fetched!.bConfirmed)).toBe("ACTIVE");
  });

  it("is idempotent for an already-confirmed member", async () => {
    const again = await store.confirmMembership({
      id: "postgres-couple-001",
      userId: "user-bravo-01",
    });
    expect(deriveCoupleStatus(again.aConfirmed, again.bConfirmed)).toBe("ACTIVE");
  });

  it("rejects confirmation by a non-member", async () => {
    await expect(
      store.confirmMembership({ id: "postgres-couple-001", userId: "user-other-01" }),
    ).rejects.toBeInstanceOf(NotCoupleMemberError);
  });

  it("disconnects the couple on leave so both partners lose durable access", async () => {
    await store.remove("postgres-couple-001");
    // Milestone 1 keeps a DISCONNECTED audit row (legacy flow deleted it);
    // either way it grants no membership.
    const after = (await store.getById("postgres-couple-001")) as {
      status?: string;
    } | null;
    expect(after === null || after.status === "DISCONNECTED").toBe(true);
    expect(await store.getForUser("user-alpha-01")).toBeNull();
    expect(await store.getForUser("user-bravo-01")).toBeNull();

    // A fresh couple can be established (new id: the audit row keeps the old).
    const reestablished = await store.create({
      id: "postgres-couple-003",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
      confirmedBy: "A",
    });
    expect(reestablished.id).toBe("postgres-couple-003");
  });
});
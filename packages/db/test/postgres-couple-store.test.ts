import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { deriveCoupleStatus } from "@couple-os/shared";
import { PostgresCoupleStore } from "../src/couples/postgres";
import { PostgresRealtimeStore } from "../src/realtime/postgres";
import { PostgresConnectionStore } from "../src/connection/postgres";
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
/**
 * Milestone 2 live PostgreSQL realtime-store tests. They live in this
 * file because the CI postgres job lists test files explicitly and the
 * workflow cannot be edited from the GitHub App; extending an already
 * listed file keeps them running in CI. Fixtures use m2-prefixed ids and
 * clean up only their own rows.
 */
describe.skipIf(!hasDatabase)("PostgresRealtimeStore (live PostgreSQL, M2)", () => {
  let pool: Pool;
  let store: PostgresRealtimeStore;
  const coupleId = "postgres-m2-couple-1";
  const userA = "user-m2-pg-alpha";
  const userB = "user-m2-pg-bravo";

  beforeAll(async () => {
    pool = new Pool({ connectionString: databaseUrl });
    const db = drizzle(pool);
    await migrate(db, {
      migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)),
    });
    await pool.query("DELETE FROM couple_events WHERE couple_id = $1", [coupleId]);
    await pool.query("DELETE FROM push_registrations WHERE token LIKE 'ExponentPushToken[m2%'");
    await pool.query("DELETE FROM couples WHERE id = $1", [coupleId]);
    await pool.query("DELETE FROM devices WHERE id = 'device-m2-pg-0001'");
    for (const userId of [userA, userB]) {
      await pool.query(
        `INSERT INTO users (id, auth_provider, auth_subject, created_at, updated_at)
         VALUES ($1, 'test', $1, now()::text, now()::text)
         ON CONFLICT (id) DO NOTHING`,
        [userId],
      );
    }
    await pool.query(
      `INSERT INTO couples (id, partner_a_id, partner_b_id, a_confirmed, b_confirmed, status, created_at, updated_at)
       VALUES ($1, $2, $3, true, true, 'ACTIVE', now()::text, now()::text)`,
      [coupleId, userA, userB],
    );
    await pool.query(
      `INSERT INTO devices (id, user_id, installation_id, name, platform, created_at, last_seen_at)
       VALUES ('device-m2-pg-0001', $1, 'install-m2-pg-01', 'Android phone', 'android', now()::text, now()::text)`,
      [userA],
    );
    store = new PostgresRealtimeStore(pool);
  });

  afterAll(async () => {
    await pool.query("DELETE FROM couple_events WHERE couple_id = $1", [coupleId]);
    await pool.query("DELETE FROM push_registrations WHERE token LIKE 'ExponentPushToken[m2%'");
    await pool.query("DELETE FROM couples WHERE id = $1", [coupleId]);
    await pool.query("DELETE FROM devices WHERE id = 'device-m2-pg-0001'");
    await pool.end();
  });

  it("assigns gapless seq under concurrent appends and dedupes resends", async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        store.appendEvent({
          id: `event-m2-pg-${String(i).padStart(4, "0")}`,
          coupleId,
          type: "session.ping",
          actorUserId: i % 2 === 0 ? userA : userB,
          payload: { n: i },
          clientEventId: `evt-m2-pg-${String(i).padStart(4, "0")}`,
        }),
      ),
    );
    const seqs = results.map((r) => r.event.seq).sort((a, b) => a - b);
    expect(seqs).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(results.every((r) => r.created)).toBe(true);

    const resend = await store.appendEvent({
      id: "event-m2-pg-resend",
      coupleId,
      type: "session.ping",
      actorUserId: userA,
      payload: { n: 999 },
      clientEventId: "evt-m2-pg-0000",
    });
    expect(resend.created).toBe(false);
    expect(resend.event.payload).toEqual({ n: 0 });

    expect(await store.seqBounds(coupleId)).toEqual({ earliest: 1, latest: 10 });
    const page = await store.listEventsAfter(coupleId, 8, 10);
    expect(page.map((event) => event.seq)).toEqual([9, 10]);
  });

  it("push registration upsert/revoke and getActiveDevice", async () => {
    const registered = await store.registerPushToken({
      id: "push-m2-pg-0001",
      userId: userA,
      deviceId: "device-m2-pg-0001",
      token: "ExponentPushToken[m2-alpha]",
      platform: "android",
    });
    expect(registered.revokedAt).toBeNull();
    expect(await store.listActivePushTokens(userA)).toHaveLength(1);

    const connection = new PostgresConnectionStore(pool);
    expect((await connection.getActiveDevice(userA, "device-m2-pg-0001"))?.id).toBe(
      "device-m2-pg-0001",
    );
    expect(await connection.getActiveDevice(userB, "device-m2-pg-0001")).toBeNull();

    expect(await store.revokePushTokensForDevice("device-m2-pg-0001")).toBe(1);
    expect(await store.listActivePushTokens(userA)).toHaveLength(0);

    // Re-registering the same token reassigns and clears revocation.
    const again = await store.registerPushToken({
      id: "push-m2-pg-0002",
      userId: userB,
      token: "ExponentPushToken[m2-alpha]",
      platform: "android",
    });
    expect(again.userId).toBe(userB);
    expect(again.revokedAt).toBeNull();
    expect(await store.revokePushToken(userB, "ExponentPushToken[m2-alpha]")).toBe(true);
    expect(await store.revokePushToken(userB, "ExponentPushToken[m2-alpha]")).toBe(false);
  });
});

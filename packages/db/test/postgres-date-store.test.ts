import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { PostgresDateStore } from "../src/dates/postgres";
import type { CreateDateInput } from "../src/dates/store";

/**
 * Live PostgreSQL date store test. Exercised during local verification and
 * CI whenever TEST_DATABASE_URL points at a disposable database (e.g.
 * `couple_os_test`). Skipped when no database is available so the suite still
 * passes on machines without PostgreSQL.
 */
const databaseUrl = process.env.TEST_DATABASE_URL;
const hasDatabase = databaseUrl !== undefined && databaseUrl !== "";

function createInput(overrides: Partial<CreateDateInput> = {}): CreateDateInput {
  return {
    id: "postgres-date-0001",
    coupleId: "couple-0001",
    title: "Anniversary dinner",
    scheduledFor: "2026-12-31T19:30:00.000Z",
    notes: null,
    location: null,
    ...overrides,
  };
}

describe.skipIf(!hasDatabase)("PostgresDateStore (live PostgreSQL)", () => {
  let pool: Pool;
  let store: PostgresDateStore;

  beforeAll(async () => {
    pool = new Pool({ connectionString: databaseUrl });
    const db = drizzle(pool);
    await migrate(db, {
      migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)),
    });
    // Only clear this suite's own table: the live PostgreSQL suites share
    // one database, so deleting from `couples` here wipes rows
    // postgres-couple-store.test.ts is asserting on (CI flake).
    await pool.query("DELETE FROM dates");
    // Milestone 1 added foreign keys dates.couple_id -> couples and
    // couples.partner_* -> users, so the fixture couples (and their users,
    // when the users table exists) must be seeded before inserting dates.
    await pool.query(`
      DO $$
      BEGIN
        IF to_regclass('public.users') IS NOT NULL THEN
          INSERT INTO users (id, auth_provider, auth_subject, created_at, updated_at)
          SELECT u, 'test', u, now()::text, now()::text
          FROM unnest(ARRAY['user-alpha-01','user-bravo-01','user-charlie-01','user-delta-01']) AS u
          ON CONFLICT (id) DO NOTHING;
        END IF;
      END $$;
    `);
    await pool.query(`
      INSERT INTO couples (id, partner_a_id, partner_b_id, a_confirmed, b_confirmed, created_at, updated_at)
      VALUES
        ('couple-0001', 'user-alpha-01', 'user-bravo-01', true, true, now()::text, now()::text),
        ('couple-0002', 'user-charlie-01', 'user-delta-01', true, true, now()::text, now()::text),
        ('couple-0003', 'user-alpha-01', 'user-charlie-01', true, true, now()::text, now()::text)
      ON CONFLICT (id) DO NOTHING;
    `);
    store = new PostgresDateStore(pool);
  });

  afterAll(async () => {
    await pool.query("DELETE FROM dates");
    await pool.end();
  });

  it("creates a PLANNED date that survives a new store instance (durable persistence)", async () => {
    const created = await store.create(createInput());
    expect(created.status).toBe("PLANNED");
    expect(created.notes).toBeNull();
    expect(created.createdAt).toBeTruthy();
    expect(created.updatedAt).toBe(created.createdAt);

    const freshStore = new PostgresDateStore(pool);
    const fetched = await freshStore.listForCouple("couple-0001");
    expect(fetched.map((date) => date.id)).toEqual(["postgres-date-0001"]);
    expect(fetched[0]?.title).toBe("Anniversary dinner");
    expect(fetched[0]?.scheduledFor).toBe("2026-12-31T19:30:00.000Z");
  });

  it("persists optional notes through a full round trip", async () => {
    await store.create(
      createInput({ id: "postgres-date-0002", notes: "Reserve the corner table" }),
    );
    const freshStore = new PostgresDateStore(pool);
    const fetched = await freshStore.listForCouple("couple-0001");
    const withNotes = fetched.find((date) => date.id === "postgres-date-0002");
    expect(withNotes?.notes).toBe("Reserve the corner table");
  });

  it("lists dates ordered by scheduled time across store instances", async () => {
    await store.create(
      createInput({
        id: "postgres-date-0003",
        scheduledFor: "2026-11-01T09:00:00.000Z",
      }),
    );

    const freshStore = new PostgresDateStore(pool);
    const listed = await freshStore.listForCouple("couple-0001");
    expect(listed.map((date) => date.scheduledFor)).toEqual([
      "2026-11-01T09:00:00.000Z",
      "2026-12-31T19:30:00.000Z",
      "2026-12-31T19:30:00.000Z",
    ]);
  });

  it("keeps couples isolated at the persistence layer", async () => {
    await store.create(
      createInput({ id: "postgres-date-other", coupleId: "couple-0002" }),
    );

    const mine = await store.listForCouple("couple-0001");
    expect(mine.every((date) => date.coupleId === "couple-0001")).toBe(true);
    expect(mine.some((date) => date.id === "postgres-date-other")).toBe(false);

    const theirs = await store.listForCouple("couple-0002");
    expect(theirs.map((date) => date.id)).toEqual(["postgres-date-other"]);

    expect(await store.listForCouple("no-such-couple")).toEqual([]);
  });

  it("fetches one date by couple scope, durably across store instances", async () => {
    await store.create(
      createInput({
        id: "postgres-date-detail",
        notes: "Window seat",
      }),
    );

    const freshStore = new PostgresDateStore(pool);
    const fetched = await freshStore.getForCouple("couple-0001", "postgres-date-detail");
    expect(fetched).not.toBeNull();
    expect(fetched?.id).toBe("postgres-date-detail");
    expect(fetched?.coupleId).toBe("couple-0001");
    expect(fetched?.notes).toBe("Window seat");
    expect(fetched?.status).toBe("PLANNED");
  });

  it("answers foreign and unknown single-date lookups with null (no existence leak)", async () => {
    await store.create(
      createInput({ id: "postgres-date-secret", coupleId: "couple-0003" }),
    );

    const freshStore = new PostgresDateStore(pool);
    // Another couple's date is indistinguishable from a missing one.
    expect(await freshStore.getForCouple("couple-0001", "postgres-date-secret")).toBeNull();
    expect(await freshStore.getForCouple("no-such-couple", "postgres-date-secret")).toBeNull();
    expect(await freshStore.getForCouple("couple-0001", "no-such-postgres-date")).toBeNull();
  });

  it("persists an optional location through a full round trip", async () => {
    await store.create(
      createInput({ id: "postgres-date-location", location: "Riverside park" }),
    );
    const freshStore = new PostgresDateStore(pool);
    const fetched = await freshStore.getForCouple("couple-0001", "postgres-date-location");
    expect(fetched?.location).toBe("Riverside park");
  });

  it("persists a validated status transition durably across store instances", async () => {
    await store.create(createInput({ id: "postgres-date-status" }));

    const writer = new PostgresDateStore(pool);
    const updated = await writer.updateStatus({
      coupleId: "couple-0001",
      dateId: "postgres-date-status",
      status: "ACTIVE",
    });
    expect(updated?.status).toBe("ACTIVE");
    expect(updated !== null && updated.updatedAt >= updated.createdAt).toBe(true);

    const freshStore = new PostgresDateStore(pool);
    expect((await freshStore.getForCouple("couple-0001", "postgres-date-status"))?.status).toBe(
      "ACTIVE",
    );
  });

  it("keeps status changes couple-scoped durably: foreign and unknown ids return null untouched", async () => {
    await store.create(createInput({ id: "postgres-date-guard", coupleId: "couple-0001" }));

    const writer = new PostgresDateStore(pool);
    expect(
      await writer.updateStatus({
        coupleId: "another-couple",
        dateId: "postgres-date-guard",
        status: "CANCELLED",
      }),
    ).toBeNull();
    expect(
      await writer.updateStatus({
        coupleId: "couple-0001",
        dateId: "never-a-real-date",
        status: "CANCELLED",
      }),
    ).toBeNull();

    const freshStore = new PostgresDateStore(pool);
    const untouched = await freshStore.getForCouple("couple-0001", "postgres-date-guard");
    expect(untouched?.status).toBe("PLANNED");
  });
});

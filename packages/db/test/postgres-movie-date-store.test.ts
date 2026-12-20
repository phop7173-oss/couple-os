import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { PostgresMovieDateStore } from "../src/movie-dates/postgres";
import {
  CannotStartMovieDateError,
  MovieDateNotFoundError,
  NotAMemberError,
} from "../src/movie-dates/store";

/**
 * Live PostgreSQL store test. Exercised during local verification and CI
 * whenever TEST_DATABASE_URL points at a disposable database (e.g.
 * `couple_os_test`). Skipped when no database is available so the suite
 * still passes on machines without PostgreSQL.
 */
const databaseUrl = process.env.TEST_DATABASE_URL;
const hasDatabase = databaseUrl !== undefined && databaseUrl !== "";

describe.skipIf(!hasDatabase)("PostgresMovieDateStore (live PostgreSQL)", () => {
  let pool: Pool;
  let store: PostgresMovieDateStore;

  beforeAll(async () => {
    pool = new Pool({ connectionString: databaseUrl });
    const db = drizzle(pool);
    await migrate(db, {
      migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)),
    });
    await pool.query("DELETE FROM movie_dates");
    // Milestone 1 added foreign keys movie_dates.partner_* -> users, so
    // the fixture users must exist (when the users table exists) before
    // inserting movie dates.
    await pool.query(`
      DO $$
      BEGIN
        IF to_regclass('public.users') IS NOT NULL THEN
          INSERT INTO users (id, auth_provider, auth_subject, created_at, updated_at)
          SELECT u, 'test', u, now()::text, now()::text
          FROM unnest(ARRAY['user-alpha-01','user-bravo-01','user-other-01']) AS u
          ON CONFLICT (id) DO NOTHING;
        END IF;
      END $$;
    `);
    store = new PostgresMovieDateStore(pool);
  });

  afterAll(async () => {
    await pool.query("DELETE FROM movie_dates");
    await pool.end();
  });

  it("creates a PENDING date that survives a new store instance (durable persistence)", async () => {
    const created = await store.create({
      id: "postgres-date-001",
      name: "Movie Night",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });
    expect(created.status).toBe("PENDING");

    const freshStore = new PostgresMovieDateStore(pool);
    const fetched = await freshStore.getById("postgres-date-001");
    expect(fetched?.status).toBe("PENDING");
    expect(fetched?.partnerAId).toBe("user-alpha-01");
  });

  it("persists readiness across store instances and gates start on a fixed movie", async () => {
    await store.create({
      id: "postgres-date-002",
      name: "Movie Night",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });

    // The creator fixes the movie (becoming ready), then the partner is ready.
    await store.setMediaSource({
      id: "postgres-date-002",
      userId: "user-alpha-01",
      media: { id: "fp-abc123", filename: "movie.mp4", mimeType: "video/mp4", duration: 5400, size: 100 },
    });
    await store.setReadiness({ id: "postgres-date-002", userId: "user-bravo-01", ready: true });

    const freshStore = new PostgresMovieDateStore(pool);
    const ready = await freshStore.getById("postgres-date-002");
    expect(ready?.aReady).toBe(true);
    expect(ready?.bReady).toBe(true);

    const started = await freshStore.start({ id: "postgres-date-002", userId: "user-alpha-01" });
    expect(started.status).toBe("STARTED");
  });

  it("never starts without a fixed movie even when both partners are ready", async () => {
    await store.create({
      id: "postgres-date-002b",
      name: "Movie Night",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });
    await store.setReadiness({ id: "postgres-date-002b", userId: "user-alpha-01", ready: true });
    await store.setReadiness({ id: "postgres-date-002b", userId: "user-bravo-01", ready: true });

    await expect(
      store.start({ id: "postgres-date-002b", userId: "user-alpha-01" }),
    ).rejects.toBeInstanceOf(CannotStartMovieDateError);
  });

  it("enforces membership for readiness and start", async () => {
    await store.create({
      id: "postgres-date-003",
      name: "Movie Night",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });

    await expect(
      store.setReadiness({ id: "postgres-date-003", userId: "user-other-01", ready: true }),
    ).rejects.toBeInstanceOf(NotAMemberError);
    await expect(
      store.start({ id: "postgres-date-003", userId: "user-other-01" }),
    ).rejects.toBeInstanceOf(NotAMemberError);
    expect(await store.isMember({ id: "postgres-date-003", userId: "user-other-01" })).toBe(false);
  });

  it("rejects start before both partners are ready and returns null for missing dates", async () => {
    await store.create({
      id: "postgres-date-004",
      name: "Movie Night",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });
    await store.setReadiness({ id: "postgres-date-004", userId: "user-alpha-01", ready: true });

    await expect(
      store.start({ id: "postgres-date-004", userId: "user-alpha-01" }),
    ).rejects.toBeInstanceOf(CannotStartMovieDateError);
    await expect(store.getById("no-such-date-0001")).resolves.toBeNull();
    await expect(
      store.setReadiness({ id: "no-such-date-0001", userId: "user-alpha-01", ready: true }),
    ).rejects.toBeInstanceOf(MovieDateNotFoundError);
  });

  it("lists only the Movie Dates shared by the requested couple", async () => {
    await store.create({
      id: "postgres-date-list-001",
      name: "Couple Alpha Night",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });
    await store.create({
      id: "postgres-date-list-002",
      name: "Couple Alpha Night 2",
      partnerAId: "user-bravo-01",
      partnerBId: "user-alpha-01",
    });
    await store.create({
      id: "postgres-date-list-003",
      name: "Couple Charlie Night",
      partnerAId: "user-charlie-01",
      partnerBId: "user-delta-01",
    });

    const fresh = new PostgresMovieDateStore(pool);
    const list = await fresh.listForCouple({
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });
    const ids = list.map((record) => record.id);
    expect(ids).toContain("postgres-date-list-001");
    expect(ids).toContain("postgres-date-list-002");
    expect(ids).not.toContain("postgres-date-list-003");
  });
});
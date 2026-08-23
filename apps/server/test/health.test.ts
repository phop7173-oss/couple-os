import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  createCoupleStore,
  createDatabaseClient,
  createDateStore,
  createMovieDateStore,
  type DatabaseClient,
  type Queryable,
} from "@couple-os/db";
import { buildApp } from "../src/app";
import { loadConfig } from "../src/config";

const silentConfig = loadConfig({ LOG_LEVEL: "silent" });

function fakeDatabaseClient(pool: Queryable | null): DatabaseClient {
  return { pool: pool as DatabaseClient["pool"] };
}

describe("GET /health", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp({
      config: silentConfig,
      database: createDatabaseClient(undefined),
      movieDates: createMovieDateStore(createDatabaseClient(undefined)),
      couples: createCoupleStore(createDatabaseClient(undefined)),
      dates: createDateStore(createDatabaseClient(undefined)),
    });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("returns the expected health shape with honest DB state when no database is configured", async () => {
    const response = await app.inject({ method: "GET", url: "/health" });
    expect(response.statusCode).toBe(200);

    const body = response.json();
    expect(body.app).toBe("couple-os");
    expect(body.version).toBe("0.1.0");
    expect(typeof body.uptimeSeconds).toBe("number");
    expect(body.database).toBe("not_configured");

    const timestamp: unknown = body.timestamp;
    expect(typeof timestamp).toBe("string");
    expect(new Date(timestamp as string).toISOString()).toBe(timestamp);
  });
});

describe("GET /health database honesty", () => {
  it("reports ok when the database probe succeeds", async () => {
    const app = await buildApp({
      config: silentConfig,
      database: fakeDatabaseClient({ query: async () => ({ rowCount: 1 }) }),
      movieDates: createMovieDateStore(createDatabaseClient(undefined)),
      couples: createCoupleStore(createDatabaseClient(undefined)),
      dates: createDateStore(createDatabaseClient(undefined)),
    });
    await app.ready();

    const response = await app.inject({ method: "GET", url: "/health" });
    expect(response.json().database).toBe("ok");
    await app.close();
  });

  it("reports unavailable when the database probe fails", async () => {
    const app = await buildApp({
      config: silentConfig,
      database: fakeDatabaseClient({
        query: async () => {
          throw new Error("connection refused");
        },
      }),
      movieDates: createMovieDateStore(createDatabaseClient(undefined)),
      couples: createCoupleStore(createDatabaseClient(undefined)),
      dates: createDateStore(createDatabaseClient(undefined)),
    });
    await app.ready();

    const response = await app.inject({ method: "GET", url: "/health" });
    expect(response.json().database).toBe("unavailable");
    await app.close();
  });
});
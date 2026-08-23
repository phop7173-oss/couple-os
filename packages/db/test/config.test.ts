import { describe, expect, it } from "vitest";
import { checkDatabaseStatus, createDatabaseClient } from "../src/client";
import { parseDatabaseUrl } from "../src/config";

describe("parseDatabaseUrl", () => {
  it("parses a full connection string", () => {
    const config = parseDatabaseUrl("postgres://alice:secret@db.example.com:5433/couple_os?sslmode=require");
    expect(config).toEqual({
      host: "db.example.com",
      port: 5433,
      database: "couple_os",
      user: "alice",
      password: "secret",
      ssl: true,
    });
  });

  it("applies the default Postgres port when omitted", () => {
    const config = parseDatabaseUrl("postgresql://localhost/couple_os");
    expect(config?.port).toBe(5432);
    expect(config?.ssl).toBe(false);
  });

  it("returns null for an absent URL", () => {
    expect(parseDatabaseUrl(undefined)).toBeNull();
    expect(parseDatabaseUrl("   ")).toBeNull();
  });

  it("returns null for a malformed URL", () => {
    expect(parseDatabaseUrl("not a url")).toBeNull();
  });

  it("returns null for a non-postgres URL", () => {
    expect(parseDatabaseUrl("mysql://localhost/db")).toBeNull();
  });

  it("returns null for an invalid port", () => {
    expect(parseDatabaseUrl("postgres://localhost:99999/db")).toBeNull();
  });
});

describe("createDatabaseClient", () => {
  it("creates a configured pool from a valid URL", () => {
    const client = createDatabaseClient("postgres://u:p@localhost:5432/couple_os");
    expect(client.pool).not.toBeNull();
  });

  it("creates a degraded null client without a URL", () => {
    const client = createDatabaseClient(undefined);
    expect(client.pool).toBeNull();
  });
});

describe("checkDatabaseStatus", () => {
  it("reports not_configured when the pool is null", async () => {
    const client = createDatabaseClient(undefined);
    await expect(checkDatabaseStatus(client)).resolves.toBe("not_configured");
  });

  it("reports ok when a probe query succeeds", async () => {
    const fake = { pool: { query: async () => ({ rowCount: 1 }) } };
    await expect(checkDatabaseStatus(fake)).resolves.toBe("ok");
  });

  it("reports unavailable when a probe query throws", async () => {
    const fake = {
      pool: {
        query: async () => {
          throw new Error("connection refused");
        },
      },
    };
    await expect(checkDatabaseStatus(fake)).resolves.toBe("unavailable");
  });

  it("reports unavailable when a probe query returns no rows", async () => {
    const fake = { pool: { query: async () => ({ rowCount: 0 }) } };
    await expect(checkDatabaseStatus(fake)).resolves.toBe("unavailable");
  });
});
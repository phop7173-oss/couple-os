import { describe, expect, it } from "vitest";
import { healthResponseSchema } from "../src/health";

const validPayload = {
  app: "couple-os",
  version: "0.1.0",
  uptimeSeconds: 12.5,
  timestamp: "2026-08-20T00:00:00.000Z",
  database: "not_configured",
} as const;

describe("healthResponseSchema", () => {
  it("accepts a valid health payload", () => {
    expect(healthResponseSchema.safeParse(validPayload).success).toBe(true);
  });

  it("accepts every database status", () => {
    for (const database of ["ok", "not_configured", "unavailable"]) {
      expect(healthResponseSchema.safeParse({ ...validPayload, database }).success).toBe(true);
    }
  });

  it("rejects a non-ISO timestamp", () => {
    const result = healthResponseSchema.safeParse({ ...validPayload, timestamp: "yesterday" });
    expect(result.success).toBe(false);
  });

  it("rejects a negative uptime", () => {
    const result = healthResponseSchema.safeParse({ ...validPayload, uptimeSeconds: -1 });
    expect(result.success).toBe(false);
  });

  it("rejects an unknown database status", () => {
    const result = healthResponseSchema.safeParse({ ...validPayload, database: "degraded" });
    expect(result.success).toBe(false);
  });

  it("rejects a missing app field", () => {
    const { app: _app, ...withoutApp } = validPayload;
    const result = healthResponseSchema.safeParse(withoutApp);
    expect(result.success).toBe(false);
  });
});
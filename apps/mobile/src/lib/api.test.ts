import { afterEach, describe, expect, it, vi } from "vitest";
import { healthResponseSchema } from "@couple-os/shared";
import { fetchHealth } from "./api";

const validHealth = {
  app: "couple-os",
  version: "0.1.0",
  uptimeSeconds: 5,
  timestamp: new Date().toISOString(),
  database: "ok",
};

function stubFetch(handler: () => Promise<unknown>, ok = true): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok,
      status: ok ? 200 : 500,
      json: async () => handler(),
    })),
  );
}

describe("fetchHealth", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns a parsed health response on success", async () => {
    stubFetch(async () => validHealth);
    const health = await fetchHealth();
    expect(healthResponseSchema.safeParse(health).success).toBe(true);
    expect(health.database).toBe("ok");
  });

  it("throws when the backend responds with an error status", async () => {
    stubFetch(async () => ({}), false);
    await expect(fetchHealth()).rejects.toThrow(/500/);
  });

  it("throws when the response does not match the shared contract", async () => {
    stubFetch(async () => ({ nonsense: true }));
    await expect(fetchHealth()).rejects.toThrow();
  });
});
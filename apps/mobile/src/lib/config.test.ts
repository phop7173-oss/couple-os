import { afterEach, describe, expect, it, vi } from "vitest";
import { apiUrl, devAuthEnabled } from "./config";
import { resolveApiUrl } from "./apiUrl";

describe("api config", () => {
  afterEach(() => {
    delete process.env.EXPO_PUBLIC_API_URL;
    delete process.env.EXPO_TEST_PACKAGER_HOST_URI;
  });

  it("provides a non-empty HTTP(S) base URL without a trailing slash", () => {
    expect(apiUrl).toMatch(/^https?:\/\//);
    expect(apiUrl.endsWith("/")).toBe(false);
  });

  it("matches URL resolution for this session's environment", () => {
    expect(apiUrl).toBe(
      resolveApiUrl({ configuredUrl: process.env.EXPO_PUBLIC_API_URL, hostUri: null }),
    );
  });

  it("derives the LAN backend from the packager host for a physical-device session", async () => {
    vi.stubEnv("EXPO_TEST_PACKAGER_HOST_URI", "192.168.7.42:8081");
    delete process.env.EXPO_PUBLIC_API_URL;
    vi.resetModules();

    const deviceConfig = await import("./config");
    expect(deviceConfig.apiUrl).toBe("http://192.168.7.42:8080");
    expect(deviceConfig.apiUrl).not.toContain("localhost");

    vi.resetModules();
  });

  it("keeps an explicitly configured API URL ahead of the packager host", async () => {
    vi.stubEnv("EXPO_TEST_PACKAGER_HOST_URI", "192.168.7.42:8081");
    process.env.EXPO_PUBLIC_API_URL = "https://api.example.com";
    vi.resetModules();

    const configured = await import("./config");
    expect(configured.apiUrl).toBe("https://api.example.com");

    vi.resetModules();
  });
});

describe("dev auth config", () => {
  const original = process.env.EXPO_PUBLIC_DEV_AUTH_ENABLED;

  afterEach(() => {
    if (original === undefined) {
      delete process.env.EXPO_PUBLIC_DEV_AUTH_ENABLED;
    } else {
      process.env.EXPO_PUBLIC_DEV_AUTH_ENABLED = original;
    }
  });

  it("sends the development identity header only on explicit opt-in (Milestone 1)", () => {
    expect(devAuthEnabled).toBe(process.env.EXPO_PUBLIC_DEV_AUTH_ENABLED === "true");
    expect(typeof devAuthEnabled).toBe("boolean");
  });
});

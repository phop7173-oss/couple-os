import { describe, expect, it } from "vitest";
import {
  createMemorySessionStore,
  getAccessToken,
  getOrCreateInstallationId,
  secureSessionStore,
  setAccessToken,
} from "./session";

describe("session persistence", () => {
  it("round-trips a session through SecureStore (restart persistence)", async () => {
    await secureSessionStore.clear();
    expect(await secureSessionStore.load()).toBeNull();
    await secureSessionStore.save({
      userId: "user-alpha-01",
      provider: "dev",
      accessToken: null,
      expiresAt: null,
    });
    // A fresh load is what app relaunch does.
    expect(await secureSessionStore.load()).toEqual({
      userId: "user-alpha-01",
      provider: "dev",
      accessToken: null,
      expiresAt: null,
    });
    await secureSessionStore.clear();
    expect(await secureSessionStore.load()).toBeNull();
  });

  it("keeps a stable installation id across calls", async () => {
    const first = await getOrCreateInstallationId();
    const second = await getOrCreateInstallationId();
    expect(first).toBe(second);
    expect(first.length).toBeGreaterThan(8);
  });

  it("memory store and token registry behave", async () => {
    const store = createMemorySessionStore();
    await store.save({ userId: "u1", provider: "clerk", accessToken: "t", expiresAt: null });
    expect((await store.load())?.userId).toBe("u1");
    setAccessToken("token-123");
    expect(getAccessToken()).toBe("token-123");
    setAccessToken(null);
    expect(getAccessToken()).toBeNull();
  });
});

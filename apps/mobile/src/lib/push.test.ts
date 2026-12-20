import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getExpoPushToken,
  registerPushTokenWithServer,
  unregisterPushTokenWithServer,
} from "./push";

// Milestone 2 push seam: honest not_configured token state (no
// expo-notifications yet) + server registration wiring.

describe("push seam (M2)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reports not_configured instead of fabricating a token", async () => {
    const state = await getExpoPushToken();
    expect(state.status).toBe("not_configured");
    if (state.status === "not_configured") {
      expect(state.reason).toContain("expo-notifications");
    }
  });

  it("registers a token with the server bound to the device", async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init: RequestInit) =>
        ({
          ok: true,
          status: 200,
          json: async () => ({
            registered: true,
            platform: "android",
            deviceId: "device-0001",
          }),
        }) as Response,
    );
    vi.stubGlobal("fetch", fetchMock);
    const result = await registerPushTokenWithServer(
      "ExponentPushToken[aaa]",
      "android",
      "device-0001",
      "user-alpha-01",
    );
    expect(result).toMatchObject({ registered: true, deviceId: "device-0001" });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/me/push-token");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      token: "ExponentPushToken[aaa]",
      platform: "android",
      deviceId: "device-0001",
    });
  });

  it("unregisters via DELETE with the token body", async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init: RequestInit) =>
        ({
          ok: true,
          status: 200,
          json: async () => ({ revoked: true }),
        }) as Response,
    );
    vi.stubGlobal("fetch", fetchMock);
    const result = await unregisterPushTokenWithServer(
      "ExponentPushToken[aaa]",
      "user-alpha-01",
    );
    expect(result).toEqual({ revoked: true });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.method).toBe("DELETE");
  });
});

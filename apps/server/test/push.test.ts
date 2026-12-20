import { describe, expect, it, vi } from "vitest";
import { ExpoPushDispatcher } from "../src/push";
import { loadConfig } from "../src/config";

// Milestone 2 push dispatcher: disabled honesty, Expo ticket handling,
// DeviceNotRegistered surfacing, failure honesty. No network: fetch is
// injected.

const input = {
  tokens: ["ExponentPushToken[aaa]", "ExponentPushToken[bbb]"],
  title: "Couple OS",
  body: "New activity from your partner",
  data: { type: "couple.event", coupleId: "couple-0001", seq: 7 },
};

describe("ExpoPushDispatcher", () => {
  it("reports disabled and never calls fetch while EXPO_PUSH_ENABLED is off", async () => {
    const fetchFn = vi.fn(async () => {
      throw new Error("must not be called");
    });
    const dispatcher = new ExpoPushDispatcher(
      { enabled: false, accessToken: null },
      fetchFn as unknown as typeof fetch,
    );
    const result = await dispatcher.dispatch(input);
    expect(result).toEqual({
      status: "disabled",
      attempted: 0,
      accepted: 0,
      invalidTokens: [],
    });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("config defaults push to disabled", () => {
    expect(loadConfig({}).push).toEqual({ enabled: false, accessToken: null });
    expect(
      loadConfig({ EXPO_PUSH_ENABLED: "true", EXPO_ACCESS_TOKEN: "secret-token" }).push,
    ).toEqual({ enabled: true, accessToken: "secret-token" });
  });

  it("sends to Expo and surfaces DeviceNotRegistered tokens for revocation", async () => {
    const fetchFn = vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe("https://exp.host/--/api/v2/push/send");
      const messages = JSON.parse(init.body as string) as Array<Record<string, unknown>>;
      expect(messages).toHaveLength(2);
      expect(messages[0]).toMatchObject({
        to: "ExponentPushToken[aaa]",
        title: "Couple OS",
        body: "New activity from your partner",
        data: { type: "couple.event", coupleId: "couple-0001", seq: 7 },
      });
      return {
        ok: true,
        json: async () => ({
          data: [
            { status: "ok", id: "ticket-1" },
            { status: "error", details: { error: "DeviceNotRegistered" } },
          ],
        }),
      } as Response;
    });
    const dispatcher = new ExpoPushDispatcher(
      { enabled: true, accessToken: null },
      fetchFn as unknown as typeof fetch,
    );
    const result = await dispatcher.dispatch(input);
    expect(result.status).toBe("partial");
    expect(result.attempted).toBe(2);
    expect(result.accepted).toBe(1);
    expect(result.invalidTokens).toEqual(["ExponentPushToken[bbb]"]);
  });

  it("reports failure honestly on HTTP and network errors", async () => {
    const httpFail = new ExpoPushDispatcher(
      { enabled: true, accessToken: null },
      (async () => ({ ok: false, json: async () => ({}) }) as Response) as typeof fetch,
    );
    expect((await httpFail.dispatch(input)).status).toBe("failed");

    const networkFail = new ExpoPushDispatcher(
      { enabled: true, accessToken: null },
      (async () => {
        throw new Error("network down");
      }) as typeof fetch,
    );
    const result = await networkFail.dispatch(input);
    expect(result.status).toBe("failed");
    expect(result.accepted).toBe(0);
  });

  it("no tokens is its own honest status", async () => {
    const dispatcher = new ExpoPushDispatcher({ enabled: true, accessToken: null });
    expect((await dispatcher.dispatch({ ...input, tokens: [] })).status).toBe(
      "no_tokens",
    );
  });
});

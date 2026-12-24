import { describe, expect, it } from "vitest";
import {
  appToHouseMessageSchema,
  houseFeatureFlagsSchema,
  parseHouseToAppMessage,
} from "../src/house-bridge";

// Integration Milestone 1: versioned, extensible house WebView bridge.

describe("house bridge contract (integration M1)", () => {
  it("parses ready and open-ended actionIntent messages", () => {
    expect(
      parseHouseToAppMessage(
        JSON.stringify({
          v: 1,
          type: "ready",
          payload: { bundleVersion: "2026-12-24" },
        }),
      )?.type,
    ).toBe("ready");
    // Future actions need no contract change: open namespaced string.
    const intent = parseHouseToAppMessage(
      JSON.stringify({
        v: 1,
        type: "actionIntent",
        payload: {
          action: "wardrobe.change",
          targetId: "outfit-2",
          params: { slot: "top" },
        },
      }),
    );
    expect(intent?.type).toBe("actionIntent");
  });

  it("rejects bad JSON, wrong version, unknown type, oversized input", () => {
    expect(parseHouseToAppMessage("not json")).toBeNull();
    expect(
      parseHouseToAppMessage(
        JSON.stringify({ v: 2, type: "ready", payload: { bundleVersion: "x" } }),
      ),
    ).toBeNull();
    expect(
      parseHouseToAppMessage(
        JSON.stringify({ v: 1, type: "stealToken", payload: {} }),
      ),
    ).toBeNull();
    expect(parseHouseToAppMessage("x".repeat(20_000))).toBeNull();
  });

  it("feature flags default off and accept future flags", () => {
    const flags = houseFeatureFlagsSchema.parse({ futureFeature: true });
    expect(flags.movieDateBridge).toBe(false);
    expect(flags.backgroundMusic).toBe(false);
    expect(flags.futureFeature).toBe(true);
  });

  it("validates app-to-house identity and presence, incl. honest unknown", () => {
    expect(
      appToHouseMessageSchema.safeParse({
        v: 1,
        type: "heroIdentity",
        payload: {
          userId: "user-alpha-01",
          coupleId: "couple-0001",
          characterId: null,
          features: {},
        },
      }).success,
    ).toBe(true);
    expect(
      appToHouseMessageSchema.safeParse({
        v: 1,
        type: "partnerPresence",
        payload: {
          partnerUserId: "user-beta-01",
          state: "unknown",
          lastSeenAt: null,
        },
      }).success,
    ).toBe(true);
    expect(
      appToHouseMessageSchema.safeParse({
        v: 1,
        type: "partnerPresence",
        payload: {
          partnerUserId: "user-beta-01",
          state: "simulated",
          lastSeenAt: null,
        },
      }).success,
    ).toBe(false);
  });
});

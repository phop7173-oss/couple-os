import { describe, expect, it } from "vitest";
import {
  canReceiveHouseAction,
  houseActionRequestSchema,
  houseStateUpdateSchema,
} from "../src/house-realtime";
import { parseHouseToAppMessage } from "../src/house-bridge";

// Integration Milestone 2: realtime character sync contract + gating.

describe("house realtime contract (integration M2)", () => {
  it("receiver-mode gating: sulk needs space, comfort always allowed", () => {
    expect(canReceiveHouseAction("partner.hug", "happy")).toBe(true);
    expect(canReceiveHouseAction("partner.hug", "sulk")).toBe(false);
    expect(canReceiveHouseAction("partner.kiss", "sad")).toBe(false);
    expect(canReceiveHouseAction("partner.comfort", "sulk")).toBe(true);
    expect(canReceiveHouseAction("partner.gift", "sulk")).toBe(false);
    expect(canReceiveHouseAction("reaction.wave", "sulk")).toBe(true);
    expect(canReceiveHouseAction("invite.movie", "sulk")).toBe(true);
    // Unknown future actions are rejected until registered.
    expect(canReceiveHouseAction("partner.teleport", "happy")).toBe(false);
  });

  it("validates bounded state updates, rejects out-of-house positions", () => {
    const ok = houseStateUpdateSchema.safeParse({
      v: 1,
      mode: "sulk",
      roomId: "living",
      position: { x: 1.5, z: -2, yaw: 0.5 },
      action: "idle",
    });
    expect(ok.success).toBe(true);
    expect(
      houseStateUpdateSchema.safeParse({
        v: 1,
        mode: "angry",
        roomId: "living",
        position: { x: 999, z: 0 },
        action: "idle",
      }).success,
    ).toBe(false);
  });

  it("action requests need idempotency id; bridge parses heroState", () => {
    expect(
      houseActionRequestSchema.safeParse({
        v: 1,
        action: "partner.hug",
        clientEventId: "house-0001",
      }).success,
    ).toBe(true);
    expect(
      houseActionRequestSchema.safeParse({ v: 1, action: "partner.hug" })
        .success,
    ).toBe(false);
    expect(
      parseHouseToAppMessage(
        JSON.stringify({
          v: 1,
          type: "heroState",
          payload: {
            mode: "happy",
            roomId: "kitchen",
            position: { x: 0, z: 0 },
            action: "cook",
          },
        }),
      )?.type,
    ).toBe("heroState");
  });
});

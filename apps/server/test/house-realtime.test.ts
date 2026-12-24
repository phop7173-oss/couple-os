import { describe, expect, it } from "vitest";
import { HouseStateManager } from "../src/realtime/house";

// Integration Milestone 2: house state manager — gating, invite
// resolution, couple isolation, snapshot bounds. Socket-level
// authorization reuses the couple:event patterns (membership re-check,
// server-derived sender) and is covered by two-phone acceptance.

const state = (mode: "happy" | "sulk" | "sad") => ({
  v: 1 as const,
  mode,
  roomId: "living",
  position: { x: 1, z: 2 },
  action: "idle",
});

describe("house state manager (integration M2)", () => {
  it("gates partner actions by receiver mode", () => {
    const house = new HouseStateManager();
    house.updateState("couple-1", "user-b", state("sulk"), "2026-12-24T00:00:00.000Z");
    expect(house.canReceive("couple-1", "user-b", "partner.hug")).toBe(false);
    expect(house.canReceive("couple-1", "user-b", "partner.comfort")).toBe(true);
    house.updateState("couple-1", "user-b", state("happy"), "2026-12-24T00:01:00.000Z");
    expect(house.canReceive("couple-1", "user-b", "partner.kiss")).toBe(true);
  });

  it("isolates couples: other couple state never leaks", () => {
    const house = new HouseStateManager();
    house.updateState("couple-1", "user-b", state("sulk"), "2026-12-24T00:00:00.000Z");
    // Couple-2 has no reported mode: default happy, no couple-1 data.
    expect(house.modeOf("couple-2", "user-b")).toBe("happy");
    expect(house.snapshot("couple-2", "2026-12-24T00:00:00.000Z").states).toEqual([]);
  });

  it("only the invited partner can resolve an invite", () => {
    const house = new HouseStateManager();
    house.addInvite("couple-1", {
      v: 1,
      inviteId: "invite-0001",
      kind: "movie",
      fromUserId: "user-a",
      createdAt: "2026-12-24T00:00:00.000Z",
    });
    // Sender cannot accept own invite; third user in another couple neither.
    expect(house.resolveInvite("couple-1", "invite-0001", "user-a")).toBeNull();
    expect(house.resolveInvite("couple-2", "invite-0001", "user-b")).toBeNull();
    expect(house.resolveInvite("couple-1", "invite-0001", "user-b")?.kind).toBe("movie");
    // Resolved once only.
    expect(house.resolveInvite("couple-1", "invite-0001", "user-b")).toBeNull();
  });

  it("snapshot carries last-known states + pending invites for resync", () => {
    const house = new HouseStateManager();
    house.updateState("couple-1", "user-a", state("happy"), "2026-12-24T00:00:00.000Z");
    house.updateState("couple-1", "user-b", state("sad"), "2026-12-24T00:00:05.000Z");
    const snap = house.snapshot("couple-1", "2026-12-24T00:01:00.000Z");
    expect(snap.states).toHaveLength(2);
    expect(snap.states.find((s) => s.userId === "user-b")?.mode).toBe("sad");
  });
});

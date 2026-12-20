import { describe, expect, it } from "vitest";
import {
  InMemoryConnectionStore,
  InMemoryCoupleStore,
  InMemoryRealtimeStore,
} from "../src/index";

// Milestone 2 realtime store (in-memory): atomic per-couple seq,
// idempotent append, replay bounds, push registration lifecycle.

const COUPLE = "couple-m2-0001";
const A = "user-m2-alpha";
const B = "user-m2-bravo";

function appendInput(seqHint: number, overrides: Record<string, unknown> = {}) {
  return {
    id: `event-m2-${String(seqHint).padStart(4, "0")}`,
    coupleId: COUPLE,
    type: "session.ping",
    actorUserId: A,
    payload: { n: seqHint },
    clientEventId: `evt-m2-${String(seqHint).padStart(4, "0")}`,
    ...overrides,
  };
}

describe("InMemoryRealtimeStore couple event log", () => {
  it("assigns per-couple monotonic seq starting at 1", async () => {
    const store = new InMemoryRealtimeStore();
    const first = await store.appendEvent(appendInput(1));
    const second = await store.appendEvent(appendInput(2, { actorUserId: B }));
    const otherCouple = await store.appendEvent(
      appendInput(3, { coupleId: "couple-m2-0002" }),
    );
    expect(first.event.seq).toBe(1);
    expect(second.event.seq).toBe(2);
    expect(otherCouple.event.seq).toBe(1);
    expect(first.created).toBe(true);
  });

  it("keeps seq unique and gapless under concurrent appends", async () => {
    const store = new InMemoryRealtimeStore();
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => store.appendEvent(appendInput(i + 1))),
    );
    const seqs = results.map((result) => result.event.seq).sort((a, b) => a - b);
    expect(seqs).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });

  it("is idempotent on (couple, actor, clientEventId)", async () => {
    const store = new InMemoryRealtimeStore();
    const first = await store.appendEvent(appendInput(1));
    const resend = await store.appendEvent(
      appendInput(99, { clientEventId: "evt-m2-0001", payload: { n: 99 } }),
    );
    expect(resend.created).toBe(false);
    expect(resend.event.seq).toBe(first.event.seq);
    expect(resend.event.payload).toEqual({ n: 1 });
    // Same clientEventId from the other partner is a distinct event.
    const partner = await store.appendEvent(
      appendInput(2, { actorUserId: B, clientEventId: "evt-m2-0001" }),
    );
    expect(partner.created).toBe(true);
    expect(partner.event.seq).toBe(2);
  });

  it("lists events after a seq in order with a limit, and reports bounds", async () => {
    const store = new InMemoryRealtimeStore();
    expect(await store.seqBounds(COUPLE)).toEqual({ earliest: null, latest: 0 });
    for (let i = 1; i <= 5; i += 1) {
      await store.appendEvent(appendInput(i));
    }
    expect(await store.seqBounds(COUPLE)).toEqual({ earliest: 1, latest: 5 });
    const page = await store.listEventsAfter(COUPLE, 2, 2);
    expect(page.map((event) => event.seq)).toEqual([3, 4]);
    expect(await store.listEventsAfter(COUPLE, 5, 10)).toEqual([]);
    expect(await store.listEventsAfter("couple-m2-none", 0, 10)).toEqual([]);
  });
});

describe("InMemoryRealtimeStore push registrations", () => {
  it("registers, reassigns on re-register, and clears revocation", async () => {
    const store = new InMemoryRealtimeStore();
    const first = await store.registerPushToken({
      id: "push-m2-0001",
      userId: A,
      deviceId: "device-m2-0001",
      token: "ExponentPushToken[aaa]",
      platform: "android",
    });
    expect(first.revokedAt).toBeNull();
    expect(await store.listActivePushTokens(A)).toHaveLength(1);

    expect(await store.revokePushToken(A, "ExponentPushToken[aaa]")).toBe(true);
    expect(await store.listActivePushTokens(A)).toHaveLength(0);
    // Already revoked / foreign revokes report false.
    expect(await store.revokePushToken(A, "ExponentPushToken[aaa]")).toBe(false);
    expect(await store.revokePushToken(B, "ExponentPushToken[aaa]")).toBe(false);

    const reassigned = await store.registerPushToken({
      id: "push-m2-0002",
      userId: B,
      deviceId: null,
      token: "ExponentPushToken[aaa]",
      platform: "android",
    });
    expect(reassigned.userId).toBe(B);
    expect(reassigned.revokedAt).toBeNull();
    expect(await store.listActivePushTokens(B)).toHaveLength(1);
    expect(await store.listActivePushTokens(A)).toHaveLength(0);
  });

  it("revokes all tokens bound to a device", async () => {
    const store = new InMemoryRealtimeStore();
    await store.registerPushToken({
      id: "push-m2-0011",
      userId: A,
      deviceId: "device-m2-0009",
      token: "ExponentPushToken[one]",
      platform: "android",
    });
    await store.registerPushToken({
      id: "push-m2-0012",
      userId: A,
      deviceId: "device-m2-0009",
      token: "ExponentPushToken[two]",
      platform: "android",
    });
    await store.registerPushToken({
      id: "push-m2-0013",
      userId: A,
      deviceId: "device-m2-0010",
      token: "ExponentPushToken[three]",
      platform: "ios",
    });
    expect(await store.revokePushTokensForDevice("device-m2-0009")).toBe(2);
    const active = await store.listActivePushTokens(A);
    expect(active.map((record) => record.token)).toEqual(["ExponentPushToken[three]"]);
  });
});

describe("ConnectionStore.getActiveDevice (M2)", () => {
  it("returns only own non-revoked devices", async () => {
    const connection = new InMemoryConnectionStore(new InMemoryCoupleStore());
    const device = await connection.registerDevice({
      id: "device-m2-active",
      userId: A,
      installationId: "install-m2-0001",
      name: "Android phone",
      platform: "android",
    });
    expect((await connection.getActiveDevice(A, device.id))?.id).toBe(device.id);
    expect(await connection.getActiveDevice(B, device.id)).toBeNull();
    expect(await connection.getActiveDevice(A, "device-m2-missing")).toBeNull();
    await connection.revokeDevice(A, device.id);
    expect(await connection.getActiveDevice(A, device.id)).toBeNull();
  });
});

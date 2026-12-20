import { describe, expect, it } from "vitest";
import {
  COUPLE_EVENT_PAYLOAD_MAX_BYTES,
  coupleEventEnvelopeSchema,
  coupleEventRequestSchema,
  coupleEventResultSchema,
  coupleJoinPayloadSchema,
  coupleJoinResultSchema,
  couplePresenceSchema,
} from "../src/events";
import {
  httpRoutes,
  registerPushTokenBodySchema,
  revokePushTokenBodySchema,
} from "../src/http";

// Milestone 2 contracts: couple event log envelope, presence, join/replay
// ack, bounded payloads, push-token routes.

const envelope = {
  v: 1,
  coupleId: "couple-0001",
  seq: 3,
  type: "session.ping",
  actorUserId: "user-alpha-01",
  payload: { note: "hi" },
  clientEventId: "evt-client-0001",
  createdAt: new Date().toISOString(),
};

describe("couple event contracts (M2)", () => {
  it("parses a v1 envelope and rejects other versions", () => {
    expect(coupleEventEnvelopeSchema.parse(envelope).seq).toBe(3);
    expect(
      coupleEventEnvelopeSchema.safeParse({ ...envelope, v: 2 }).success,
    ).toBe(false);
    expect(
      coupleEventEnvelopeSchema.safeParse({ ...envelope, seq: 0 }).success,
    ).toBe(false);
  });

  it("bounds event type shape", () => {
    for (const type of ["session.ping", "dashboard.note-updated", "a", "x1.y_2"]) {
      expect(
        coupleEventRequestSchema.safeParse({
          type,
          payload: {},
          clientEventId: "evt-client-0001",
        }).success,
      ).toBe(true);
    }
    for (const type of ["", "Session.Ping", "1abc", "has space", "a".repeat(65)]) {
      expect(
        coupleEventRequestSchema.safeParse({
          type,
          payload: {},
          clientEventId: "evt-client-0001",
        }).success,
      ).toBe(false);
    }
  });

  it("requires an object payload under the byte cap and a clientEventId", () => {
    expect(
      coupleEventRequestSchema.safeParse({
        type: "session.ping",
        payload: "not-an-object",
        clientEventId: "evt-client-0001",
      }).success,
    ).toBe(false);
    expect(
      coupleEventRequestSchema.safeParse({ type: "session.ping", payload: {} })
        .success,
    ).toBe(false);
    const oversized = { blob: "x".repeat(COUPLE_EVENT_PAYLOAD_MAX_BYTES) };
    expect(
      coupleEventRequestSchema.safeParse({
        type: "session.ping",
        payload: oversized,
        clientEventId: "evt-client-0001",
      }).success,
    ).toBe(false);
  });

  it("parses join payload/result with replay and gap", () => {
    expect(coupleJoinPayloadSchema.parse({}).lastSeq).toBeUndefined();
    expect(coupleJoinPayloadSchema.parse({ lastSeq: 2 }).lastSeq).toBe(2);
    expect(coupleJoinPayloadSchema.safeParse({ lastSeq: -1 }).success).toBe(false);
    const joined = coupleJoinResultSchema.parse({
      status: "joined",
      coupleId: "couple-0001",
      presence: {
        v: 1,
        coupleId: "couple-0001",
        partners: [
          { userId: "user-alpha-01", online: true, deviceCount: 1, lastSeenAt: null },
          { userId: "user-bravo-01", online: false, deviceCount: 0, lastSeenAt: null },
        ],
      },
      latestSeq: 3,
      replay: [envelope],
      gap: false,
    });
    expect(joined.status).toBe("joined");
    expect(
      coupleJoinResultSchema.parse({ status: "rejected", reason: "rate_limited" })
        .status,
    ).toBe("rejected");
  });

  it("presence requires exactly two partners", () => {
    const partner = {
      userId: "user-alpha-01",
      online: true,
      deviceCount: 2,
      lastSeenAt: null,
    };
    expect(
      couplePresenceSchema.safeParse({
        v: 1,
        coupleId: "couple-0001",
        partners: [partner],
      }).success,
    ).toBe(false);
    expect(
      couplePresenceSchema.safeParse({
        v: 1,
        coupleId: "couple-0001",
        partners: [partner, partner, partner],
      }).success,
    ).toBe(false);
  });

  it("event result carries rate_limited rejections", () => {
    expect(
      coupleEventResultSchema.parse({ status: "rejected", reason: "rate_limited" })
        .status,
    ).toBe("rejected");
    expect(
      coupleEventResultSchema.parse({ status: "sent", event: envelope }).status,
    ).toBe("sent");
  });

  it("declares push-token routes and bodies", () => {
    expect(httpRoutes.registerPushToken.method).toBe("POST");
    expect(httpRoutes.registerPushToken.path).toBe("/me/push-token");
    expect(httpRoutes.revokePushToken.method).toBe("DELETE");
    expect(httpRoutes.revokePushToken.path).toBe("/me/push-token");
    expect(
      registerPushTokenBodySchema.safeParse({
        token: "ExponentPushToken[abc]",
        platform: "android",
        deviceId: "device-0001",
      }).success,
    ).toBe(true);
    expect(
      registerPushTokenBodySchema.safeParse({ token: "", platform: "android" })
        .success,
    ).toBe(false);
    expect(revokePushTokenBodySchema.safeParse({ token: "x" }).success).toBe(true);
  });
});

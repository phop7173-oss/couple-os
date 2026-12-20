import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import type { FastifyInstance } from "fastify";
import { io as createClient, type Socket } from "socket.io-client";
import type {
  ClientToServerEvents,
  CoupleEventEnvelope,
  CoupleEventResult,
  CoupleJoinResult,
  CouplePresence,
  ServerToClientEvents,
} from "@couple-os/contracts";
import {
  createConnectionStore,
  createCoupleStore,
  createDatabaseClient,
  createDateStore,
  createMovieDateStore,
  createRealtimeStore,
  type RealtimeStore,
} from "@couple-os/db";
import { buildApp } from "../src/app";
import { loadConfig } from "../src/config";
import type { PushDispatchInput, PushDispatchResult, PushDispatcher } from "../src/push";

// Milestone 2 — Realtime Networking Core acceptance:
// couple room presence (multi-device), event log append/idempotency,
// reconnect replay + gap, third-user isolation, malformed + rate-limit
// (incl. abuse disconnect), device-revoke socket eviction, revoked-device
// handshake rejection, push registration + wake dispatch to offline
// partner. Human two-device acceptance is separate and still pending.

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

const A = "user-m2-alpha";
const B = "user-m2-bravo";
const C = "user-m2-charlie";

function dev(userId: string): Record<string, string> {
  return { "x-couple-os-dev-user": userId };
}

async function pairCouple(app: FastifyInstance, inviter: string, accepter: string) {
  const invite = await app.inject({
    method: "POST",
    url: "/couple/invites",
    headers: dev(inviter),
  });
  expect(invite.statusCode).toBe(201);
  const { code } = invite.json() as { code: string };
  const accepted = await app.inject({
    method: "POST",
    url: "/couple/invites/accept",
    headers: dev(accepter),
    payload: { code },
  });
  expect(accepted.statusCode).toBe(200);
  return (accepted.json() as { id: string }).id;
}

async function registerDevice(
  app: FastifyInstance,
  userId: string,
  installationId: string,
): Promise<string> {
  const response = await app.inject({
    method: "POST",
    url: "/me/devices",
    headers: dev(userId),
    payload: { installationId, name: "Android phone", platform: "android" },
  });
  expect(response.statusCode).toBe(201);
  return (response.json() as { id: string }).id;
}

function connect(port: number, userId: string, deviceId?: string): Promise<Client> {
  const client: Client = createClient(`http://127.0.0.1:${port}`, {
    transports: ["websocket"],
    auth: { devUser: userId, ...(deviceId !== undefined ? { deviceId } : {}) },
    reconnection: false,
  });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("connect timed out")), 5000);
    client.once("connect", () => {
      clearTimeout(timer);
      resolve(client);
    });
    client.once("connect_error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

function connectError(port: number, userId: string, deviceId: string): Promise<Error> {
  const client: Client = createClient(`http://127.0.0.1:${port}`, {
    transports: ["websocket"],
    auth: { devUser: userId, deviceId },
    reconnection: false,
  });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("connect_error timed out")), 5000);
    client.once("connect_error", (error) => {
      clearTimeout(timer);
      client.disconnect();
      resolve(error);
    });
    client.once("connect", () => {
      clearTimeout(timer);
      client.disconnect();
      reject(new Error("connection unexpectedly succeeded"));
    });
  });
}

function emitAck<T>(client: Client, event: string, payload: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${event} ack timed out`)), 5000);
    (client.emit as (e: string, p: unknown, ack: (r: T) => void) => void)(
      event,
      payload,
      (result) => {
        clearTimeout(timer);
        resolve(result);
      },
    );
  });
}

function joinCouple(client: Client, lastSeq?: number): Promise<CoupleJoinResult> {
  return emitAck<CoupleJoinResult>(client, "couple:join", { lastSeq });
}

function sendCoupleEvent(
  client: Client,
  clientEventId: string,
  payload: Record<string, unknown> = { note: "hi" },
  type = "session.ping",
): Promise<CoupleEventResult> {
  return emitAck<CoupleEventResult>(client, "couple:event", {
    type,
    payload,
    clientEventId,
  });
}

async function waitFor(
  predicate: () => boolean,
  label: string,
  timeoutMs = 5000,
): Promise<void> {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error(`timed out waiting for ${label}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("realtime core M2 (couple room, presence, event log, push)", () => {
  let app: FastifyInstance;
  let port: number;
  let coupleId: string;
  let realtimeStore: RealtimeStore;
  const pushCalls: PushDispatchInput[] = [];
  let pushInvalidTokens: string[] = [];
  const clients: Client[] = [];
  let deviceA1: string;
  let deviceA2: string;
  let deviceB1: string;
  let socketA: Client;
  let socketB: Client;
  const eventsAtA: CoupleEventEnvelope[] = [];
  const eventsAtB: CoupleEventEnvelope[] = [];
  const presenceAtA: CouplePresence[] = [];
  const presenceAtB: CouplePresence[] = [];

  async function open(userId: string, deviceId?: string): Promise<Client> {
    const client = await connect(port, userId, deviceId);
    clients.push(client);
    return client;
  }

  beforeAll(async () => {
    const database = createDatabaseClient(undefined);
    const couples = createCoupleStore(database);
    realtimeStore = createRealtimeStore(database);
    const fakeDispatcher: PushDispatcher = {
      async dispatch(input): Promise<PushDispatchResult> {
        pushCalls.push(input);
        return {
          status: "sent",
          attempted: input.tokens.length,
          accepted: input.tokens.length,
          invalidTokens: pushInvalidTokens,
        };
      },
    };
    app = await buildApp({
      config: loadConfig({ LOG_LEVEL: "silent", DEV_AUTH_ENABLED: "true" }),
      database,
      movieDates: createMovieDateStore(database),
      couples,
      dates: createDateStore(database),
      connection: createConnectionStore(database, couples),
      realtime: realtimeStore,
      pushDispatcher: fakeDispatcher,
      replayLimit: 2,
    });
    await app.listen({ host: "127.0.0.1", port: 0 });
    port = (app.server.address() as AddressInfo).port;
    coupleId = await pairCouple(app, A, B);
    deviceA1 = await registerDevice(app, A, "install-m2-a1");
    deviceA2 = await registerDevice(app, A, "install-m2-a2");
    deviceB1 = await registerDevice(app, B, "install-m2-b1");
  });

  afterAll(async () => {
    for (const client of clients) {
      client.disconnect();
    }
    await app.close();
  });

  it("couple:join returns presence + empty replay; partner join broadcasts presence", async () => {
    socketA = await open(A, deviceA1);
    socketA.on("couple:event", (event) => eventsAtA.push(event));
    socketA.on("presence:update", (presence) => presenceAtA.push(presence));

    const joinA = await joinCouple(socketA);
    expect(joinA.status).toBe("joined");
    if (joinA.status !== "joined") throw new Error("unreachable");
    expect(joinA.coupleId).toBe(coupleId);
    expect(joinA.latestSeq).toBe(0);
    expect(joinA.replay).toEqual([]);
    expect(joinA.gap).toBe(false);
    const partnerA = joinA.presence.partners.find((p) => p.userId === A);
    const partnerB = joinA.presence.partners.find((p) => p.userId === B);
    expect(partnerA).toMatchObject({ online: true, deviceCount: 1 });
    expect(partnerB).toMatchObject({ online: false, deviceCount: 0 });

    socketB = await open(B, deviceB1);
    socketB.on("couple:event", (event) => eventsAtB.push(event));
    socketB.on("presence:update", (presence) => presenceAtB.push(presence));
    const joinB = await joinCouple(socketB);
    expect(joinB.status).toBe("joined");

    await waitFor(
      () =>
        presenceAtA.some((presence) =>
          presence.partners.some((p) => p.userId === B && p.online),
        ),
      "A to see B online",
    );
  });

  it("couple:event persists, broadcasts to both partners, ack carries seq", async () => {
    const result = await sendCoupleEvent(socketA, "evt-m2-0001", { note: "first" });
    expect(result.status).toBe("sent");
    if (result.status !== "sent") throw new Error("unreachable");
    expect(result.event).toMatchObject({
      v: 1,
      coupleId,
      seq: 1,
      type: "session.ping",
      actorUserId: A,
      clientEventId: "evt-m2-0001",
    });
    await waitFor(() => eventsAtB.length === 1, "B receives event");
    await waitFor(() => eventsAtA.length === 1, "sender receives broadcast");
    expect(eventsAtB[0]?.payload).toEqual({ note: "first" });
  });

  it("idempotent resend returns same seq without duplicate broadcast", async () => {
    const resend = await sendCoupleEvent(socketA, "evt-m2-0001", { note: "changed" });
    expect(resend.status).toBe("sent");
    if (resend.status !== "sent") throw new Error("unreachable");
    expect(resend.event.seq).toBe(1);
    expect(resend.event.payload).toEqual({ note: "first" });
    await delay(150);
    expect(eventsAtB).toHaveLength(1);
  });

  it("rejects malformed couple events and sends before joining", async () => {
    const badType = await emitAck<CoupleEventResult>(socketA, "couple:event", {
      type: "Not Valid!",
      payload: {},
      clientEventId: "evt-m2-bad1",
    });
    expect(badType).toEqual({ status: "rejected", reason: "invalid_event" });

    const oversized = await sendCoupleEvent(socketA, "evt-m2-bad2", {
      blob: "x".repeat(9000),
    });
    expect(oversized).toEqual({ status: "rejected", reason: "invalid_event" });

    const notJoined = await open(A, deviceA2);
    const unauthorized = await sendCoupleEvent(notJoined, "evt-m2-bad3");
    expect(unauthorized).toEqual({ status: "rejected", reason: "unauthorized" });
    notJoined.disconnect();
  });

  it("third user cannot join the couple room and receives no events", async () => {
    const socketC = await open(C);
    const eventsAtC: CoupleEventEnvelope[] = [];
    const presenceAtC: CouplePresence[] = [];
    socketC.on("couple:event", (event) => eventsAtC.push(event));
    socketC.on("presence:update", (presence) => presenceAtC.push(presence));

    const joinC = await joinCouple(socketC);
    expect(joinC).toEqual({ status: "rejected", reason: "no_active_couple" });
    const sendC = await sendCoupleEvent(socketC, "evt-m2-c001");
    expect(sendC).toEqual({ status: "rejected", reason: "unauthorized" });

    const sent = await sendCoupleEvent(socketB, "evt-m2-0002", { note: "second" });
    expect(sent.status).toBe("sent");
    await waitFor(() => eventsAtA.length === 2, "A receives B event");
    await delay(150);
    expect(eventsAtC).toHaveLength(0);
    expect(presenceAtC).toHaveLength(0);
    socketC.disconnect();
  });

  it("reconnect replay returns missed events; truncated and ahead cursors flag gap", async () => {
    socketB.disconnect();
    await waitFor(
      () =>
        presenceAtA.some((presence) =>
          presence.partners.some((p) => p.userId === B && !p.online),
        ),
      "A to see B offline",
    );
    // B last applied seq 2. A appends seq 3,4,5 while B is away.
    for (const n of [3, 4, 5]) {
      const result = await sendCoupleEvent(socketA, `evt-m2-000${n}`, { n });
      expect(result.status).toBe("sent");
    }

    socketB = await open(B, deviceB1);
    socketB.on("couple:event", (event) => eventsAtB.push(event));
    socketB.on("presence:update", (presence) => presenceAtB.push(presence));

    // replayLimit is 2 in this app: first page is truncated -> gap.
    const page1 = await joinCouple(socketB, 2);
    expect(page1.status).toBe("joined");
    if (page1.status !== "joined") throw new Error("unreachable");
    expect(page1.replay.map((event) => event.seq)).toEqual([3, 4]);
    expect(page1.latestSeq).toBe(5);
    expect(page1.gap).toBe(true);

    const page2 = await joinCouple(socketB, 4);
    if (page2.status !== "joined") throw new Error("unreachable");
    expect(page2.replay.map((event) => event.seq)).toEqual([5]);
    expect(page2.gap).toBe(false);

    const ahead = await joinCouple(socketB, 999);
    if (ahead.status !== "joined") throw new Error("unreachable");
    expect(ahead.replay).toEqual([]);
    expect(ahead.gap).toBe(true);
    expect(ahead.latestSeq).toBe(5);
  });

  it("presence counts devices: second device online, one leaving stays online", async () => {
    const socketA2 = await open(A, deviceA2);
    const joinA2 = await joinCouple(socketA2);
    if (joinA2.status !== "joined") throw new Error("unreachable");
    expect(
      joinA2.presence.partners.find((p) => p.userId === A),
    ).toMatchObject({ online: true, deviceCount: 2 });

    const before = presenceAtB.length;
    socketA2.disconnect();
    await waitFor(
      () =>
        presenceAtB
          .slice(before)
          .some((presence) =>
            presence.partners.some(
              (p) => p.userId === A && p.online && p.deviceCount === 1,
            ),
          ),
      "B to see A still online with one device",
    );
  });

  it("push routes validate device ownership; wake push fires for offline partner", async () => {
    // Foreign device id is rejected.
    const foreign = await app.inject({
      method: "POST",
      url: "/me/push-token",
      headers: dev(B),
      payload: {
        token: "ExponentPushToken[bravo]",
        platform: "android",
        deviceId: deviceA1,
      },
    });
    expect(foreign.statusCode).toBe(404);

    const registered = await app.inject({
      method: "POST",
      url: "/me/push-token",
      headers: dev(B),
      payload: {
        token: "ExponentPushToken[bravo]",
        platform: "android",
        deviceId: deviceB1,
      },
    });
    expect(registered.statusCode).toBe(200);
    expect(registered.json()).toMatchObject({ registered: true, deviceId: deviceB1 });

    // Partner online: no wake push.
    pushCalls.length = 0;
    await sendCoupleEvent(socketA, "evt-m2-0006", { note: "online" });
    await delay(200);
    expect(pushCalls).toHaveLength(0);

    // Partner offline: generic wake push, routing data only, no payload.
    socketB.disconnect();
    await delay(200);
    const sent = await sendCoupleEvent(socketA, "evt-m2-0007", {
      secretNote: "must-not-leak",
    });
    expect(sent.status).toBe("sent");
    await waitFor(() => pushCalls.length === 1, "wake push dispatched");
    expect(pushCalls[0]?.tokens).toEqual(["ExponentPushToken[bravo]"]);
    expect(pushCalls[0]?.body).toBe("New activity from your partner");
    expect(pushCalls[0]?.data).toMatchObject({ type: "couple.event", coupleId });
    expect(JSON.stringify(pushCalls[0])).not.toContain("must-not-leak");

    // DeviceNotRegistered tokens are revoked after dispatch.
    pushInvalidTokens = ["ExponentPushToken[bravo]"];
    await sendCoupleEvent(socketA, "evt-m2-0008", { note: "again" });
    await waitFor(() => pushCalls.length === 2, "second wake push");
    await waitFor(
      () => true,
      "settle",
      100,
    ).catch(() => undefined);
    await delay(100);
    expect(await realtimeStore.listActivePushTokens(B)).toHaveLength(0);
    pushInvalidTokens = [];

    // DELETE revokes own token; unknown token reports revoked:false.
    await app.inject({
      method: "POST",
      url: "/me/push-token",
      headers: dev(B),
      payload: { token: "ExponentPushToken[bravo2]", platform: "android" },
    });
    const revoked = await app.inject({
      method: "DELETE",
      url: "/me/push-token",
      headers: dev(B),
      payload: { token: "ExponentPushToken[bravo2]" },
    });
    expect(revoked.json()).toEqual({ revoked: true });
    const again = await app.inject({
      method: "DELETE",
      url: "/me/push-token",
      headers: dev(B),
      payload: { token: "ExponentPushToken[bravo2]" },
    });
    expect(again.json()).toEqual({ revoked: false });
  });

  it("device revoke disconnects only that device, revokes its push tokens, blocks handshake", async () => {
    // A currently has socketA on deviceA1. Add a second socket on deviceA2.
    const socketA2 = await open(A, deviceA2);
    await joinCouple(socketA2);
    await app.inject({
      method: "POST",
      url: "/me/push-token",
      headers: dev(A),
      payload: {
        token: "ExponentPushToken[alpha1]",
        platform: "android",
        deviceId: deviceA1,
      },
    });
    expect(await realtimeStore.listActivePushTokens(A)).toHaveLength(1);

    let a1Disconnected = false;
    socketA.once("disconnect", () => {
      a1Disconnected = true;
    });
    const response = await app.inject({
      method: "DELETE",
      url: `/me/devices/${deviceA1}`,
      headers: dev(A),
    });
    expect(response.statusCode).toBe(200);
    await waitFor(() => a1Disconnected, "deviceA1 socket disconnected");
    await delay(150);
    expect(socketA2.connected).toBe(true);
    expect(await realtimeStore.listActivePushTokens(A)).toHaveLength(0);

    // Revoked device cannot handshake; foreign device cannot either.
    const revokedError = await connectError(port, A, deviceA1);
    expect(revokedError.message).toBe("device revoked");
    const foreignError = await connectError(port, A, deviceB1);
    expect(foreignError.message).toBe("device revoked");

    socketA2.disconnect();
  });
});

describe("realtime rate limiting M2", () => {
  let app: FastifyInstance;
  let port: number;
  const clients: Client[] = [];

  beforeAll(async () => {
    const database = createDatabaseClient(undefined);
    const couples = createCoupleStore(database);
    app = await buildApp({
      config: loadConfig({ LOG_LEVEL: "silent", DEV_AUTH_ENABLED: "true" }),
      database,
      movieDates: createMovieDateStore(database),
      couples,
      dates: createDateStore(database),
      connection: createConnectionStore(database, couples),
      realtime: createRealtimeStore(database),
      rateLimits: {
        "couple:event": { limit: 3, windowMs: 60_000 },
        "chat:message": { limit: 2, windowMs: 60_000 },
        ping: { limit: 2, windowMs: 60_000 },
      },
    });
    await app.listen({ host: "127.0.0.1", port: 0 });
    port = (app.server.address() as AddressInfo).port;
    await pairCouple(app, "user-m2-rate-a", "user-m2-rate-b");
  });

  afterAll(async () => {
    for (const client of clients) {
      client.disconnect();
    }
    await app.close();
  });

  it("drops over-limit events with rate_limited ack and disconnects on abuse", async () => {
    const client = await connect(port, "user-m2-rate-a");
    clients.push(client);
    const joined = await joinCouple(client);
    expect(joined.status).toBe("joined");

    for (let i = 1; i <= 3; i += 1) {
      const result = await sendCoupleEvent(client, `evt-rate-000${i}`);
      expect(result.status).toBe("sent");
    }
    const limited = await sendCoupleEvent(client, "evt-rate-0004");
    expect(limited).toEqual({ status: "rejected", reason: "rate_limited" });
    expect(client.connected).toBe(true);

    // Abuse: >3x the limit (9) in the window disconnects the socket.
    let disconnected = false;
    client.once("disconnect", () => {
      disconnected = true;
    });
    for (let i = 5; i <= 12 && client.connected; i += 1) {
      await sendCoupleEvent(client, `evt-rate-${String(i).padStart(4, "0")}`).catch(
        () => undefined,
      );
    }
    await waitFor(() => disconnected, "abusive socket disconnected");
  });

  it("rate limits chat:message with an honest ack; malformed still rejected first-class", async () => {
    const client = await connect(port, "user-m2-rate-b");
    clients.push(client);
    // Not in any movie-date room: first two are unauthorized, third is
    // rate_limited (limit 2) — proving the limiter wraps the handler.
    const payload = { movieDateId: "movie-date-none", content: "hello" };
    const first = await emitAck<{ status: string; reason?: string }>(
      client,
      "chat:message",
      payload,
    );
    expect(first).toEqual({ status: "rejected", reason: "unauthorized" });
    await emitAck(client, "chat:message", payload);
    const third = await emitAck<{ status: string; reason?: string }>(
      client,
      "chat:message",
      payload,
    );
    expect(third).toEqual({ status: "rejected", reason: "rate_limited" });
    client.disconnect();
  });
});

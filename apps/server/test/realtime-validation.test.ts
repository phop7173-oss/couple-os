import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import type { FastifyInstance } from "fastify";
import { io as createClient, type Socket } from "socket.io-client";
import type {
  ClientToServerEvents,
  PlaybackStateUpdatedPayload,
  RoomJoinResult,
  ServerToClientEvents,
} from "@couple-os/contracts";
import {
  createCoupleStore,
  createDatabaseClient,
  createDateStore,
  createMovieDateStore,
} from "@couple-os/db";
import type { MediaSource, MovieDateView } from "@couple-os/shared";
import { buildApp } from "../src/app";
import { loadConfig } from "../src/config";

// COUPLE-023C — realtime payload validation. Every client→server socket
// payload is runtime-validated (schema + bounds) with ack guards and
// handler try/catch. Malformed, oversized, or unauthorized payloads must
// be rejected without crashing the server or corrupting state, and valid
// traffic must keep working afterwards. Stale drift must not override a
// deliberate pause.

const silentConfig = loadConfig({ LOG_LEVEL: "silent", DEV_AUTH_ENABLED: "true" });
const DEV_USER_A = "user-alpha-01";
const DEV_USER_B = "user-bravo-01";

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const fixedMedia: MediaSource = {
  id: "fp-12345678",
  filename: "movie.mp4",
  mimeType: "video/mp4",
  duration: 5400,
  size: 0,
};

function emitRaw(socket: ClientSocket, event: string, payload: unknown): void {
  (socket as unknown as { emit: (ev: string, data: unknown) => void }).emit(event, payload);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe("COUPLE-023C realtime payload validation", () => {
  let app: FastifyInstance;
  let port: number;
  let socketA: ClientSocket;
  let socketB: ClientSocket;

  beforeAll(async () => {
    app = await buildApp({
      config: silentConfig,
      database: createDatabaseClient(undefined),
      movieDates: createMovieDateStore(createDatabaseClient(undefined)),
      couples: createCoupleStore(createDatabaseClient(undefined)),
      dates: createDateStore(createDatabaseClient(undefined)),
    });
    await app.ready();
    await app.listen({ host: "127.0.0.1", port: 0 });
    port = (app.server.address() as AddressInfo).port;

    const couple = await app.inject({
      method: "POST",
      url: "/couples",
      headers: { "x-couple-os-dev-user": DEV_USER_A },
      payload: { partnerAId: DEV_USER_A, partnerBId: DEV_USER_B },
    });
    expect(couple.statusCode).toBe(201);
    // Milestone 1: shared resources require an ACTIVE couple, so the partner accepts membership.
    const joined = await app.inject({
      method: "POST",
      url: "/couple/join",
      headers: { "x-couple-os-dev-user": DEV_USER_B },
    });
    expect(joined.statusCode).toBe(200);

    socketA = await connect(port, DEV_USER_A);
    socketB = await connect(port, DEV_USER_B);
  });

  afterAll(async () => {
    socketA.disconnect();
    socketB.disconnect();
    await app.close();
  });

  async function createDate(withMedia = false): Promise<string> {
    const created = await app.inject({
      method: "POST",
      url: "/movie-dates",
      headers: { "x-couple-os-dev-user": DEV_USER_A },
      payload: { name: "Movie Night" },
    });
    expect(created.statusCode).toBe(201);
    const id = (created.json() as MovieDateView).id;
    if (withMedia) {
      const media = await app.inject({
        method: "PATCH",
        url: `/movie-dates/${id}/media`,
        headers: { "x-couple-os-dev-user": DEV_USER_A },
        payload: fixedMedia,
      });
      expect(media.statusCode).toBe(200);
    }
    return id;
  }

  it("rejects malformed ping payloads and still answers valid pings", async () => {
    const malformedAck = await Promise.race([
      new Promise<unknown>((resolve) => {
        (socketA as unknown as {
          emit: (ev: string, data: unknown, ack: (result: unknown) => void) => void;
        }).emit("ping", { clientTime: "not-a-timestamp" }, resolve);
      }),
      delay(300).then(() => null),
    ]);
    expect(malformedAck).toBeNull();

    // Missing ack callback must not crash the handler either.
    emitRaw(socketA, "ping", { clientTime: new Date().toISOString() });
    emitRaw(socketA, "ping", null);
    emitRaw(socketA, "ping", "garbage");

    const pong = await new Promise<{ serverTime: string }>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("ping ack timed out")), 3000);
      socketA.emit("ping", { clientTime: new Date().toISOString() }, (result) => {
        clearTimeout(timer);
        resolve(result);
      });
    });
    expect(typeof pong.serverTime).toBe("string");
  });

  it("rejects malformed room:join payloads with a rejected ack, valid join still works", async () => {
    const id = await createDate();
    for (const payload of [
      null,
      "garbage",
      {},
      { roomKey: 12345 },
      { roomKey: "../../etc/passwd" },
      { roomKey: "x".repeat(500) },
    ]) {
      const result = await new Promise<RoomJoinResult>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("room:join ack timed out")), 3000);
        (socketA as unknown as {
          emit: (ev: string, data: unknown, ack: (result: RoomJoinResult) => void) => void;
        }).emit("room:join", payload, (ackResult) => {
          clearTimeout(timer);
          resolve(ackResult);
        });
      });
      expect(result.status).toBe("rejected");
    }
    const joined = await joinRoom(socketA, id);
    expect(joined.status).toBe("joined");
  });

  it("rejects malformed/oversized playback updates without corrupting state", async () => {
    const id = await createDate();
    await joinRoom(socketA, id);
    await joinRoom(socketB, id);

    const received: PlaybackStateUpdatedPayload[] = [];
    const listener = (payload: PlaybackStateUpdatedPayload): void => {
      if (payload.movieDateId === id) {
        received.push(payload);
      }
    };
    socketB.on("playback:state", listener);
    try {
      for (const payload of [
        null,
        "garbage",
        { movieDateId: id, status: "playing", position: "50" },
        { movieDateId: id, status: "rewinding", position: 50 },
        { movieDateId: id, status: "playing", position: -10 },
        { movieDateId: id, status: "playing", position: 1e12 },
        { movieDateId: id, status: "playing", position: null },
        { movieDateId: { nested: true }, status: "playing", position: 10 },
        { movieDateId: id, status: "playing", position: 10, kind: "teleport" },
        { movieDateId: id, status: "playing", position: 10, baseRevision: -1 },
      ]) {
        emitRaw(socketA, "playback:update", payload);
      }
      await delay(300);
      expect(received).toHaveLength(0);

      // Valid traffic still works and starts from a clean revision.
      const valid = onceEvent(socketB, "playback:state");
      socketA.emit("playback:update", {
        movieDateId: id,
        status: "playing",
        position: 12,
        kind: "intent",
        baseRevision: 0,
      });
      const state = await valid;
      expect(state.state).toMatchObject({ status: "playing", position: 12, revision: 1 });
    } finally {
      socketB.off("playback:state", listener);
    }
  });

  it("drops stale drift so it cannot override a deliberate pause", async () => {
    const id = await createDate();
    await joinRoom(socketA, id);
    await joinRoom(socketB, id);

    const received: PlaybackStateUpdatedPayload[] = [];
    const listener = (payload: PlaybackStateUpdatedPayload): void => {
      if (payload.movieDateId === id) {
        received.push(payload);
      }
    };
    socketB.on("playback:state", listener);
    try {
      // Partner A plays (intent, revision 1), partner B pauses (intent, 2).
      socketA.emit("playback:update", {
        movieDateId: id,
        status: "playing",
        position: 100,
        kind: "intent",
        baseRevision: 0,
      });
      await delay(100);
      socketB.emit("playback:update", {
        movieDateId: id,
        status: "paused",
        position: 101,
        kind: "intent",
        baseRevision: 1,
      });
      await delay(100);
      expect(received).toHaveLength(2);

      // A's periodic drift, emitted before B's pause was known, arrives
      // late claiming "playing" — it must be dropped, not un-pause B.
      socketA.emit("playback:update", {
        movieDateId: id,
        status: "playing",
        position: 102,
        kind: "drift",
        baseRevision: 1,
      });
      // Status-inconsistent drift is dropped even with a fresh base.
      socketA.emit("playback:update", {
        movieDateId: id,
        status: "playing",
        position: 103,
        kind: "drift",
        baseRevision: 2,
      });
      await delay(300);
      expect(received).toHaveLength(2);
      expect(received[1]?.state.status).toBe("paused");

      // Fresh, status-consistent drift is accepted.
      const drift = onceEvent(socketB, "playback:state");
      socketB.emit("playback:update", {
        movieDateId: id,
        status: "paused",
        position: 101,
        kind: "drift",
        baseRevision: 2,
      });
      const driftState = await drift;
      expect(driftState.state).toMatchObject({ status: "paused", revision: 3 });
    } finally {
      socketB.off("playback:state", listener);
    }
  });

  it("rejects malformed/oversized transfer and signaling payloads", async () => {
    const id = await createDate(true);
    await joinRoom(socketA, id);
    await joinRoom(socketB, id);
    const tid = "transfer-valid-01";

    const signals: unknown[] = [];
    const states: unknown[] = [];
    const onSignal = (payload: unknown): void => {
      signals.push(payload);
    };
    const onState = (payload: unknown): void => {
      states.push(payload);
    };
    socketB.on("webrtc:signal", onSignal as never);
    socketA.on("transfer:state", onState as never);
    try {
      // Malformed requests never create a session / notify the partner.
      emitRaw(socketB, "transfer:request", { movieDateId: id, mediaId: fixedMedia.id });
      emitRaw(socketB, "transfer:request", {
        movieDateId: id,
        mediaId: fixedMedia.id,
        transferId: "short",
      });
      emitRaw(socketB, "transfer:request", null);
      await delay(250);
      expect(states).toHaveLength(0);

      // Valid request establishes the session.
      const notified = onceEvent(socketA, "transfer:state");
      socketB.emit("transfer:request", {
        movieDateId: id,
        mediaId: fixedMedia.id,
        transferId: tid,
      });
      await notified;

      // Oversized / malformed accept + signal + state are rejected.
      emitRaw(socketA, "transfer:accept", {
        movieDateId: id,
        transferId: tid,
        mediaId: fixedMedia.id,
        metadata: {
          transferId: tid,
          mediaId: fixedMedia.id,
          filename: "movie.mp4",
          mimeType: "video/mp4",
          size: 1e15,
          totalChunks: 10,
        },
      });
      emitRaw(socketA, "webrtc:signal", {
        movieDateId: id,
        transferId: tid,
        type: "offer",
        sdp: "x".repeat(200_000),
      });
      emitRaw(socketA, "webrtc:signal", {
        movieDateId: id,
        transferId: tid,
        type: "ice",
        // candidate missing
      });
      emitRaw(socketA, "transfer:state", {
        movieDateId: id,
        transferId: tid,
        state: "transferring",
        progress: 5,
      });
      emitRaw(socketA, "transfer:state", {
        movieDateId: id,
        transferId: tid,
        state: "exploded",
      });
      await delay(300);
      expect(signals).toHaveLength(0);

      // Valid accept + offer still flow after the garbage.
      const accepted = onceEvent(socketB, "transfer:accepted");
      socketA.emit("transfer:accept", {
        movieDateId: id,
        transferId: tid,
        mediaId: fixedMedia.id,
        metadata: {
          transferId: tid,
          mediaId: fixedMedia.id,
          filename: "movie.mp4",
          mimeType: "video/mp4",
          size: 1024,
          totalChunks: 1,
        },
      });
      await accepted;
      const offer = onceEvent(socketB, "webrtc:signal");
      socketA.emit("webrtc:signal", {
        movieDateId: id,
        transferId: tid,
        type: "offer",
        sdp: "v=0 valid-offer",
      });
      const relayed = await offer;
      expect(relayed.signal.type).toBe("offer");
    } finally {
      socketB.off("webrtc:signal", onSignal as never);
      socketA.off("transfer:state", onState as never);
    }
  });

  it("blocks non-participant signal injection and session cancellation", async () => {
    const id = await createDate(true);
    await joinRoom(socketA, id);
    await joinRoom(socketB, id);
    // A second socket for partner A joins the room but is NOT a participant
    // in the transfer session below.
    const intruder = await connect(port, DEV_USER_A);
    try {
      await joinRoom(intruder, id);
      const tid = "transfer-guard-01";
      const notified = onceEvent(socketA, "transfer:state");
      socketB.emit("transfer:request", {
        movieDateId: id,
        mediaId: fixedMedia.id,
        transferId: tid,
      });
      await notified;
      const accepted = onceEvent(socketB, "transfer:accepted");
      socketA.emit("transfer:accept", {
        movieDateId: id,
        transferId: tid,
        mediaId: fixedMedia.id,
        metadata: {
          transferId: tid,
          mediaId: fixedMedia.id,
          filename: "movie.mp4",
          mimeType: "video/mp4",
          size: 1024,
          totalChunks: 1,
        },
      });
      await accepted;

      const signals: unknown[] = [];
      const onSignal = (payload: unknown): void => {
        signals.push(payload);
      };
      socketB.on("webrtc:signal", onSignal as never);
      try {
        // Intruder tries to inject signaling and cancel the session.
        intruder.emit("webrtc:signal", {
          movieDateId: id,
          transferId: tid,
          type: "offer",
          sdp: "v=0 injected",
        });
        intruder.emit("transfer:state", {
          movieDateId: id,
          transferId: tid,
          state: "cancelled",
        });
        await delay(300);
        expect(signals).toHaveLength(0);

        // The real session is untouched: the sender's offer still relays.
        const offer = onceEvent(socketB, "webrtc:signal");
        socketA.emit("webrtc:signal", {
          movieDateId: id,
          transferId: tid,
          type: "offer",
          sdp: "v=0 real-offer",
        });
        const relayed = await offer;
        expect(relayed.signal.sdp).toBe("v=0 real-offer");
      } finally {
        socketB.off("webrtc:signal", onSignal as never);
      }
    } finally {
      intruder.disconnect();
    }
  });
});

function connect(port: number, devUser: string): Promise<ClientSocket> {
  const socket = createClient(`http://127.0.0.1:${port}`, {
    transports: ["websocket"],
    auth: { devUser },
  });
  return new Promise((resolve, reject) => {
    socket.once("connect", () => resolve(socket));
    socket.once("connect_error", reject);
  });
}

function joinRoom(socket: ClientSocket, roomKey: string): Promise<RoomJoinResult> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("room:join ack timed out")), 3000);
    socket.emit("room:join", { roomKey }, (result) => {
      clearTimeout(timer);
      resolve(result);
    });
  });
}

function onceEvent<Event extends keyof ServerToClientEvents>(
  socket: ClientSocket,
  event: Event,
): Promise<Parameters<ServerToClientEvents[Event]>[0]> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${event} timed out`)), 3000);
    const untyped = socket as unknown as {
      once: (ev: string, cb: (payload: unknown) => void) => void;
    };
    untyped.once(event, (payload) => {
      clearTimeout(timer);
      resolve(payload as Parameters<ServerToClientEvents[Event]>[0]);
    });
  });
}

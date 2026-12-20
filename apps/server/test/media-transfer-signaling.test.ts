import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import type { FastifyInstance } from "fastify";
import { io as createClient, type Socket } from "socket.io-client";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "@couple-os/contracts";
import { createCoupleStore, createDatabaseClient, createDateStore, createMovieDateStore } from "@couple-os/db";
import type { MediaSource, MovieDateView } from "@couple-os/shared";
import { buildApp } from "../src/app";
import { loadConfig } from "../src/config";

const silentConfig = loadConfig({ LOG_LEVEL: "silent", DEV_AUTH_ENABLED: "true" });
const DEV_USER_A = "user-alpha-01";
const DEV_USER_B = "user-bravo-01";

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

function fpMedia(filename: string): string {
  let hash = 5381;
  const seed = `${filename}::video/mp4::size-unavailable`.toLowerCase();
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 33) ^ seed.charCodeAt(i);
  }
  return "fp-" + (hash >>> 0).toString(16).padStart(8, "0");
}

const fixedMedia: MediaSource = {
  id: fpMedia("movie.mp4"),
  filename: "movie.mp4",
  mimeType: "video/mp4",
  duration: 5400,
  size: 0,
};

function transferId(): string {
  return `transfer-${Math.random().toString(36).slice(2, 12)}`;
}

describe("COUPLE-023B media-transfer signaling (realtime relay)", () => {
  let app: FastifyInstance;
  let port: number;
  let socketA: ClientSocket;
  let socketB: ClientSocket;
  let dateId: string;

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

    const created = await app.inject({
      method: "POST",
      url: "/movie-dates",
      headers: { "x-couple-os-dev-user": DEV_USER_A },
      payload: { name: "Movie Night" },
    });
    expect(created.statusCode).toBe(201);
    dateId = (created.json() as MovieDateView).id;

    const media = await app.inject({
      method: "PATCH",
      url: `/movie-dates/${dateId}/media`,
      headers: { "x-couple-os-dev-user": DEV_USER_A },
      payload: fixedMedia,
    });
    expect(media.statusCode).toBe(200);

    socketA = await connect(port, DEV_USER_A);
    socketB = await connect(port, DEV_USER_B);
    await joinRoom(socketA, dateId);
    await joinRoom(socketB, dateId);
  });

  afterAll(async () => {
    socketA.disconnect();
    socketB.disconnect();
    await app.close();
  });

  /**
   * Establishes a transfer session the way two real clients do: partner B
   * requests the fixed media, creator A is notified, then A accepts (which
   * resolves the creator socket id and the real file metadata). Signaling then
   * has both endpoints populated.
   */
  async function establishSession(): Promise<string> {
    const tid = transferId();
    socketB.emit("transfer:request", { movieDateId: dateId, mediaId: fixedMedia.id, transferId: tid });
    await onceEvent(socketA, "transfer:state");
    socketA.emit("transfer:accept", {
      movieDateId: dateId,
      transferId: tid,
      mediaId: fixedMedia.id,
      metadata: {
        transferId: tid,
        mediaId: fixedMedia.id,
        filename: fixedMedia.filename,
        mimeType: fixedMedia.mimeType,
        size: 2_500_000_000,
        totalChunks: Math.ceil(2_500_000_000 / (256 * 1024)),
      },
    });
    await onceEvent(socketB, "transfer:accepted");
    return tid;
  }

  it("relays a WebRTC offer from the creator to the partner", async () => {
    const tid = await establishSession();

    const offerForB = onceEvent(socketB, "webrtc:signal");
    socketA.emit("webrtc:signal", {
      movieDateId: dateId,
      transferId: tid,
      type: "offer",
      sdp: "v=0 mock-offer; m=application 9 DTLS/SCTP 5000",
    });
    const relayed = await offerForB;
    expect(relayed.fromRole).toBe("sender");
    expect(relayed.signal.type).toBe("offer");
    expect(relayed.signal.sdp).toContain("mock-offer");
  });

  it("relays the partner's answer back to the creator", async () => {
    const tid = await establishSession();

    const answerForA = onceEvent(socketA, "webrtc:signal");
    socketB.emit("webrtc:signal", {
      movieDateId: dateId,
      transferId: tid,
      type: "answer",
      sdp: "v=0 mock-answer",
    });
    const back = await answerForA;
    expect(back.fromRole).toBe("receiver");
    expect(back.signal.type).toBe("answer");
  });

  it("relays ICE candidates in both directions", async () => {
    const tid = await establishSession();

    const iceForB = onceEvent(socketB, "webrtc:signal");
    socketA.emit("webrtc:signal", {
      movieDateId: dateId,
      transferId: tid,
      type: "ice",
      candidate: "candidate:1 1 UDP 2122252543 10.0.0.1 54321 typ host",
    });
    const ice = await iceForB;
    expect(ice.signal.type).toBe("ice");

    const iceForA = onceEvent(socketA, "webrtc:signal");
    socketB.emit("webrtc:signal", {
      movieDateId: dateId,
      transferId: tid,
      type: "ice",
      candidate: "candidate:2 1 UDP 2122252543 10.0.0.2 54322 typ host",
    });
    const iceB = await iceForA;
    expect(iceB.signal.type).toBe("ice");
  });

  it("creator accept relays the real client-side metadata to the receiver (size resolved)", async () => {
    const tid = transferId();
    socketB.emit("transfer:request", { movieDateId: dateId, mediaId: fixedMedia.id, transferId: tid });
    await onceEvent(socketA, "transfer:state");

    const acceptedForB = onceEvent(socketB, "transfer:accepted");
    const size = 2_500_000_000;
    const totalChunks = Math.ceil(size / (256 * 1024));
    socketA.emit("transfer:accept", {
      movieDateId: dateId,
      transferId: tid,
      mediaId: fixedMedia.id,
      metadata: {
        transferId: tid,
        mediaId: fixedMedia.id,
        filename: fixedMedia.filename,
        mimeType: fixedMedia.mimeType,
        size,
        totalChunks,
      },
    });

    const accepted = await acceptedForB;
    expect(accepted.movieDateId).toBe(dateId);
    expect(accepted.metadata.size).toBe(size);
    expect(accepted.metadata.totalChunks).toBe(totalChunks);
  });

  it("relays transfer completion/cancel state to the counterpart", async () => {
    const tid = transferId();
    socketB.emit("transfer:request", { movieDateId: dateId, mediaId: fixedMedia.id, transferId: tid });
    await onceEvent(socketA, "transfer:state");
    socketA.emit("transfer:accept", {
      movieDateId: dateId,
      transferId: tid,
      mediaId: fixedMedia.id,
      metadata: {
        transferId: tid,
        mediaId: fixedMedia.id,
        filename: fixedMedia.filename,
        mimeType: fixedMedia.mimeType,
        size: 2_500_000_000,
        totalChunks: Math.ceil(2_500_000_000 / (256 * 1024)),
      },
    });
    await onceEvent(socketB, "transfer:accepted");

    const progressForB = onceEvent(socketB, "transfer:state");
    socketA.emit("transfer:state", {
      movieDateId: dateId,
      transferId: tid,
      state: "transferring",
      progress: 0.5,
      offset: 1_250_000_000,
    });
    const progress = await progressForB;
    expect(progress.state).toBe("transferring");
    expect(progress.progress).toBe(0.5);

    const cancelForB = onceEvent(socketB, "transfer:state");
    socketA.emit("transfer:state", {
      movieDateId: dateId,
      transferId: tid,
      state: "cancelled",
    });
    const cancelled = await cancelForB;
    expect(cancelled.state).toBe("cancelled");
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

function joinRoom(socket: ClientSocket, roomKey: string): Promise<unknown> {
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
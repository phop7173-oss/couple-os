import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import type { FastifyInstance } from "fastify";
import { io as createClient, type Socket } from "socket.io-client";
import type {
  ChatMessageBroadcastPayload,
  ChatMessageResult,
  ClientToServerEvents,
  RoomJoinResult,
  ServerToClientEvents,
} from "@couple-os/contracts";
import { createCoupleStore, createDatabaseClient, createDateStore, createMovieDateStore } from "@couple-os/db";
import type { MovieDateView } from "@couple-os/shared";
import { buildApp } from "../src/app";
import { loadConfig } from "../src/config";

const silentConfig = loadConfig({ LOG_LEVEL: "silent", DEV_AUTH_ENABLED: "true" });
const DEV_USER_A = "user-alpha-01";
const DEV_USER_B = "user-bravo-01";
const DEV_USER_OTHER = "user-other-01";

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

describe("Movie Date chat (COUPLE-024)", () => {
  let app: FastifyInstance;
  let port: number;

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
  });

  afterAll(async () => {
    await app.close();
  });

  async function createDate(): Promise<string> {
    const response = await app.inject({
      method: "POST",
      url: "/movie-dates",
      headers: { "x-couple-os-dev-user": DEV_USER_A },
      payload: { name: "Movie Night" },
    });
    expect(response.statusCode).toBe(201);
    return (response.json() as MovieDateView).id;
  }

  it("broadcasts an authorized message to both partners with server-derived sender", async () => {
    const id = await createDate();
    const a = await connect(port, DEV_USER_A);
    const b = await connect(port, DEV_USER_B);
    try {
      await joinRoom(a, id);
      await joinRoom(b, id);

      const forB = onceChat(b);
      const forA = onceChat(a);
      // The client claims a different sender; the server must ignore it.
      const result = await sendRaw(a, {
        movieDateId: id,
        content: "  pause for snacks?  ",
        senderId: DEV_USER_OTHER,
        clientMessageId: "chat-test-0001",
      });

      expect(result.status).toBe("sent");
      if (result.status !== "sent") throw new Error("expected sent");
      expect(result.message.senderId).toBe(DEV_USER_A);
      expect(result.message.content).toBe("pause for snacks?");
      expect(result.message.movieDateId).toBe(id);
      expect(result.message.id).toMatch(/^[a-zA-Z0-9_-]{8,64}$/);
      expect(Number.isNaN(Date.parse(result.message.createdAt))).toBe(false);

      const receivedByB = await forB;
      expect(receivedByB).toEqual(result.message);
      const receivedByA = await forA;
      expect(receivedByA.id).toBe(result.message.id);
    } finally {
      a.disconnect();
      b.disconnect();
    }
  });

  it("rejects a non-member and broadcasts nothing", async () => {
    const id = await createDate();
    const a = await connect(port, DEV_USER_A);
    const other = await connect(port, DEV_USER_OTHER);
    try {
      await joinRoom(a, id);
      expect(await joinRoom(other, id)).toEqual({
        status: "rejected",
        roomKey: id,
      });

      let received = false;
      a.on("chat:message", () => {
        received = true;
      });
      const result = await send(other, id, "let me in");
      expect(result).toEqual({ status: "rejected", reason: "unauthorized" });
      await sleep(150);
      expect(received).toBe(false);
    } finally {
      a.disconnect();
      other.disconnect();
    }
  });

  it("isolates chat between different Movie Date rooms", async () => {
    const idA = await createDate();
    const idB = await createDate();
    const a = await connect(port, DEV_USER_A);
    const b = await connect(port, DEV_USER_B);
    try {
      await joinRoom(a, idA);
      await joinRoom(b, idB);

      let leaked = false;
      b.on("chat:message", (payload: ChatMessageBroadcastPayload) => {
        if (payload.movieDateId === idA) leaked = true;
      });

      const result = await send(a, idA, "only for room A");
      expect(result.status).toBe("sent");
      // B is a partner in date B but has not joined room A, so sending
      // into room A from B's socket is unauthorized too.
      const cross = await send(b, idA, "cross-room attempt");
      expect(cross).toEqual({ status: "rejected", reason: "unauthorized" });

      await sleep(150);
      expect(leaked).toBe(false);
    } finally {
      a.disconnect();
      b.disconnect();
    }
  });

  it("rejects empty, whitespace-only, and overlong messages", async () => {
    const id = await createDate();
    const a = await connect(port, DEV_USER_A);
    const b = await connect(port, DEV_USER_B);
    try {
      await joinRoom(a, id);
      await joinRoom(b, id);
      let received = false;
      b.on("chat:message", () => {
        received = true;
      });

      for (const content of ["", "   \n ", "a".repeat(501)]) {
        const result = await send(a, id, content);
        expect(result).toEqual({
          status: "rejected",
          reason: "invalid_message",
        });
      }
      await sleep(150);
      expect(received).toBe(false);

      const ok = await send(a, id, "a".repeat(500));
      expect(ok.status).toBe("sent");
    } finally {
      a.disconnect();
      b.disconnect();
    }
  });

  it("does not replay chat history after reconnect", async () => {
    const id = await createDate();
    const a = await connect(port, DEV_USER_A);
    let b = await connect(port, DEV_USER_B);
    try {
      await joinRoom(a, id);
      await joinRoom(b, id);
      const first = onceChat(b);
      await send(a, id, "before disconnect");
      await first;

      b.disconnect();
      b = await connect(port, DEV_USER_B);
      let replayed = false;
      b.on("chat:message", () => {
        replayed = true;
      });
      await joinRoom(b, id);
      await sleep(200);
      expect(replayed).toBe(false);
    } finally {
      a.disconnect();
      b.disconnect();
    }
  });
});

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

function send(
  socket: ClientSocket,
  movieDateId: string,
  content: string,
): Promise<ChatMessageResult> {
  return sendRaw(socket, { movieDateId, content });
}

function sendRaw(
  socket: ClientSocket,
  payload: Record<string, unknown>,
): Promise<ChatMessageResult> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("chat:message ack timed out")), 3000);
    const untyped = socket as unknown as {
      emit: (
        event: string,
        payload: unknown,
        ack: (result: ChatMessageResult) => void,
      ) => void;
    };
    untyped.emit("chat:message", payload, (result) => {
      clearTimeout(timer);
      resolve(result);
    });
  });
}

function onceChat(socket: ClientSocket): Promise<ChatMessageBroadcastPayload> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("chat:message timed out")), 3000);
    socket.once("chat:message", (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

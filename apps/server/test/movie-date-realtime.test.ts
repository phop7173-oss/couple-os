import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import type { FastifyInstance } from "fastify";
import { io as createClient, type Socket } from "socket.io-client";
import type {
  ClientToServerEvents,
  ReadinessUpdatedPayload,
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

describe("Movie Date readiness realtime", () => {
  let app: FastifyInstance;
  let port: number;
  let socketA: ClientSocket;
  let socketB: ClientSocket;
  let socketOther: ClientSocket;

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

    // Movie Date creation is couple-authorized: establish the couple first.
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
    socketOther = await connect(port, DEV_USER_OTHER);
  });

  afterAll(async () => {
    socketA.disconnect();
    socketB.disconnect();
    socketOther.disconnect();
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

  it("admits both partners to the date room and rejects a non-member", async () => {
    const id = await createDate();

    const defaultPlayback = {
      status: "paused",
      position: 0,
      revision: 0,
      updatedAt: "1970-01-01T00:00:00.000Z",
    };
    expect(await joinRoom(socketA, id)).toEqual({
      status: "joined",
      roomKey: id,
      presence: { movieDateId: id, presentUserIds: [DEV_USER_A] },
      playbackState: defaultPlayback,
    });
    expect(await joinRoom(socketB, id)).toEqual({
      status: "joined",
      roomKey: id,
      presence: { movieDateId: id, presentUserIds: [DEV_USER_A, DEV_USER_B] },
      playbackState: defaultPlayback,
    });
    expect(await joinRoom(socketOther, id)).toEqual({ status: "rejected", roomKey: id });
  });

  it("broadcasts readiness updates to both partners in real time", async () => {
    const id = await createDate();
    await joinRoom(socketA, id);
    await joinRoom(socketB, id);

    const updatePromiseA = onceEvent<"readiness:updated">(socketA, "readiness:updated");
    const updatePromiseB = onceEvent<"readiness:updated">(socketB, "readiness:updated");

    await app.inject({
      method: "PATCH",
      url: `/movie-dates/${id}/readiness`,
      headers: { "x-couple-os-dev-user": DEV_USER_A },
      payload: { ready: true },
    });

    const [forA, forB] = await Promise.all([updatePromiseA, updatePromiseB]);
    expect(forA.movieDateId).toBe(id);
    expect(forA.state.partnerA.ready).toBe(true);
    expect(forA.state.canStart).toBe(false);
    expect(forB.state).toEqual(forA.state);
  });

  it("broadcasts date:started to both partners once the movie is fixed and both are ready", async () => {
    const id = await createDate();
    await joinRoom(socketA, id);
    await joinRoom(socketB, id);

    // The creator fixes the movie — making the creator ready server-side.
    await app.inject({
      method: "PATCH",
      url: `/movie-dates/${id}/media`,
      headers: { "x-couple-os-dev-user": DEV_USER_A },
      payload: {
        id: "fp-abc123",
        filename: "movie.mp4",
        mimeType: "video/mp4",
        duration: 5400,
        size: 100,
      },
    });
    await app.inject({
      method: "PATCH",
      url: `/movie-dates/${id}/readiness`,
      headers: { "x-couple-os-dev-user": DEV_USER_B },
      payload: { ready: true },
    });

    const startPromiseA = onceEvent<"date:started">(socketA, "date:started");
    const startPromiseB = onceEvent<"date:started">(socketB, "date:started");

    await app.inject({
      method: "POST",
      url: `/movie-dates/${id}/start`,
      headers: { "x-couple-os-dev-user": DEV_USER_A },
    });

    const [forA, forB] = await Promise.all([startPromiseA, startPromiseB]);
    expect(forA.state.status).toBe("STARTED");
    expect(forB.state.status).toBe("STARTED");
  });

  it("does not broadcast to a non-member who failed to join the room", async () => {
    const id = await createDate();
    await joinRoom(socketA, id);
    await joinRoom(socketB, id);
    expect(await joinRoom(socketOther, id)).toEqual({ status: "rejected", roomKey: id });

    let received = false;
    socketOther.on("readiness:updated", (_payload: ReadinessUpdatedPayload) => {
      received = true;
    });

    await app.inject({
      method: "PATCH",
      url: `/movie-dates/${id}/readiness`,
      headers: { "x-couple-os-dev-user": DEV_USER_A },
      payload: { ready: true },
    });

    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(received).toBe(false);
  });

  it("reports both partners present in the shared room after they join", async () => {
    const id = await createDate();
    const a = await connect(port, DEV_USER_A);
    const b = await connect(port, DEV_USER_B);
    try {
      const resultA = await joinRoom(a, id);
      const resultB = await joinRoom(b, id);

      expect(resultA.status).toBe("joined");
      expect(resultA.presence).toEqual({
        movieDateId: id,
        presentUserIds: [DEV_USER_A],
      });
      expect(resultB.presence).toEqual({
        movieDateId: id,
        presentUserIds: [DEV_USER_A, DEV_USER_B],
      });
    } finally {
      a.disconnect();
      b.disconnect();
    }
  });

  it("broadcasts a partner's presence to the other partner when they enter the room", async () => {
    const id = await createDate();
    const a = await connect(port, DEV_USER_A);
    const b = await connect(port, DEV_USER_B);
    try {
      await joinRoom(a, id);

      // A is already in the room; when B joins, A should be told the shared
      // room now contains both partners (the joining socket already learns the
      // same set from its join result's presence field).
      const presencePromiseA = onceEvent<"room:presence">(a, "room:presence");
      await joinRoom(b, id);

      const receivedForA = await presencePromiseA;
      expect(receivedForA).toEqual({
        movieDateId: id,
        presentUserIds: [DEV_USER_A, DEV_USER_B],
      });
    } finally {
      a.disconnect();
      b.disconnect();
    }
  });

  it("removes a disconnecting partner from presence and broadcasts the update", async () => {
    const id = await createDate();
    const a = await connect(port, DEV_USER_A);
    const b = await connect(port, DEV_USER_B);
    try {
      await joinRoom(a, id);
      await joinRoom(b, id);

      // B observes A's presence; when A disconnects B receives the reduced set.
      const presencePromiseB = onceEvent<"room:presence">(b, "room:presence");
      a.disconnect();
      const receivedForB = await presencePromiseB;

      expect(receivedForB).toEqual({ movieDateId: id, presentUserIds: [DEV_USER_B] });
    } finally {
      b.disconnect();
    }
  });

  it("restores presence for a partner who reconnects back into the same room", async () => {
    const id = await createDate();
    const a = await connect(port, DEV_USER_A);
    const b = await connect(port, DEV_USER_B);
    try {
      await joinRoom(a, id);
      await joinRoom(b, id);

      // A briefly drops, then reconnects and re-joins the same shared room.
      a.disconnect();
      const reconnectedA = await connect(port, DEV_USER_A);
      try {
        const result = await joinRoom(reconnectedA, id);
        expect(result.status).toBe("joined");
        expect(result.presence).toEqual({
          movieDateId: id,
          presentUserIds: [DEV_USER_A, DEV_USER_B],
        });
      } finally {
        reconnectedA.disconnect();
      }
    } finally {
      b.disconnect();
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
    // The Socket emitter's generic listener typing fights the indexed generic
    // Event key; this cast narrows `once` to the event strings we actually use.
    const untyped = socket as unknown as {
      once: (ev: string, cb: (payload: unknown) => void) => void;
    };
    untyped.once(event, (payload) => {
      clearTimeout(timer);
      resolve(payload as Parameters<ServerToClientEvents[Event]>[0]);
    });
  });
}
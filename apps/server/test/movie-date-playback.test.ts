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
import { createCoupleStore, createDatabaseClient, createDateStore, createMovieDateStore } from "@couple-os/db";
import type { MovieDateView } from "@couple-os/shared";
import { buildApp } from "../src/app";
import { loadConfig } from "../src/config";

const silentConfig = loadConfig({ LOG_LEVEL: "silent", DEV_AUTH_ENABLED: "true" });
const DEV_USER_A = "user-alpha-01";
const DEV_USER_B = "user-bravo-01";
const DEV_USER_OTHER = "user-other-01";

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

describe("Movie Date playback synchronization", () => {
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

  function play(
    socket: ClientSocket,
    id: string,
    position: number,
  ): void {
    socket.emit("playback:update", { movieDateId: id, status: "playing", position });
  }

  function pause(
    socket: ClientSocket,
    id: string,
    position: number,
  ): void {
    socket.emit("playback:update", { movieDateId: id, status: "paused", position });
  }

  it("returns the initial default playback state on join", async () => {
    const id = await createDate();
    const result: RoomJoinResult = await joinRoom(socketA, id);
    expect(result.status).toBe("joined");
    expect(result.playbackState).toEqual({
      status: "paused",
      position: 0,
      revision: 0,
      updatedAt: "1970-01-01T00:00:00.000Z",
    });
  });

  it("propagates play from partner A to partner B", async () => {
    const id = await createDate();
    await joinRoom(socketA, id);
    await joinRoom(socketB, id);

    const promiseB = onceEvent<"playback:state">(socketB, "playback:state");
    play(socketA, id, 12.5);

    const forB = await promiseB;
    expect(forB.movieDateId).toBe(id);
    expect(forB.state.status).toBe("playing");
    expect(forB.state.position).toBe(12.5);
    expect(forB.state.revision).toBe(1);
  });

  it("propagates pause from partner B to partner A", async () => {
    const id = await createDate();
    await joinRoom(socketA, id);
    await joinRoom(socketB, id);

    await waitForEvent<"playback:state">(socketA, "playback:state", () =>
      play(socketA, id, 30),
    );
    const pausePromiseA = onceEvent<"playback:state">(socketA, "playback:state");
    pause(socketB, id, 45.25);

    const forA = await pausePromiseA;
    expect(forA.state.status).toBe("paused");
    expect(forA.state.position).toBe(45.25);
  });

  it("synchronizes a seek explicitly", async () => {
    const id = await createDate();
    await joinRoom(socketA, id);
    await joinRoom(socketB, id);

    // A plays at 10s, then seeks by pausing at the new position 200s. The
    // second event (revision 2) reflects the sought position.
    const firstPromiseB = onceEvent<"playback:state">(socketB, "playback:state");
    play(socketA, id, 10);
    await firstPromiseB;
    const seekPromiseB = onceEvent<"playback:state">(socketB, "playback:state");
    pause(socketA, id, 200);

    const forB = await seekPromiseB;
    expect(forB.state.position).toBe(200);
    expect(forB.state.revision).toBe(2);
  });

  it("does not allow a non-member to affect playback state", async () => {
    const id = await createDate();
    await joinRoom(socketA, id);
    await joinRoom(socketB, id);
    expect(await joinRoom(socketOther, id)).toEqual({ status: "rejected", roomKey: id });

    let received = false;
    socketOther.on("playback:state", (_payload: PlaybackStateUpdatedPayload) => {
      received = true;
    });

    play(socketOther, id, 99);
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(received).toBe(false);
  });

  it("keeps the latest state after a partner reconnects", async () => {
    const id = await createDate();
    const a = await connect(port, DEV_USER_A);
    const b = await connect(port, DEV_USER_B);
    try {
      await joinRoom(a, id);
      await joinRoom(b, id);

      // A sets playback state while B is connected.
      await waitForEvent<"playback:state">(b, "playback:state", () => play(a, id, 150));

      // B disconnects and reconnects; on rejoin the join ack carries the
      // authoritative playback state, so B recovers the shared session.
      b.disconnect();
      const reconnectedB = await connect(port, DEV_USER_B);
      try {
        const result = await joinRoom(reconnectedB, id);
        expect(result.status).toBe("joined");
        expect(result.playbackState).toEqual({
          status: "playing",
          position: 150,
          revision: 1,
          updatedAt: expect.any(String) as unknown as string,
        });
      } finally {
        reconnectedB.disconnect();
      }
    } finally {
      a.disconnect();
    }
  });

  it("isolates playback state between different couples", async () => {
    const idA = await createDate();
    const idB = await createDate();
    // Use dedicated sockets so shared socket state stays clean.
    const a = await connect(port, DEV_USER_A);
    const b = await connect(port, DEV_USER_B);
    try {
      await joinRoom(a, idA);
      await joinRoom(b, idB);

      // Partner A plays in date A; partner B is only in date B and must not
      // receive date A's playback events.
      let receivedForDateA = false;
      b.on("playback:state", (payload: PlaybackStateUpdatedPayload) => {
        if (payload.movieDateId === idA) {
          receivedForDateA = true;
        }
      });

      play(a, idA, 80);
      await new Promise((resolve) => setTimeout(resolve, 150));
      expect(receivedForDateA).toBe(false);
    } finally {
      a.disconnect();
      b.disconnect();
    }
  });

  it("monotonically increments the playback revision (feedback away from loops)", async () => {
    const id = await createDate();
    await joinRoom(socketA, id);
    await joinRoom(socketB, id);

    const statePromiseA = onceEvent<"playback:state">(socketA, "playback:state");
    play(socketA, id, 5);
    const first = await statePromiseA;

    const statePromiseA2 = onceEvent<"playback:state">(socketA, "playback:state");
    pause(socketB, id, 10);
    const second = await statePromiseA2;
    expect(second.state.revision).toBeGreaterThan(first.state.revision);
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

/**
 * Fires `run` then waits for the given event on the socket. Used to
 * sequence dependent events so later assertions observe the latest state.
 */
async function waitForEvent<Event extends keyof ServerToClientEvents>(
  socket: ClientSocket,
  event: Event,
  run: () => void,
): Promise<Parameters<ServerToClientEvents[Event]>[0]> {
  const promise = onceEvent<Event>(socket, event);
  run();
  return promise;
}

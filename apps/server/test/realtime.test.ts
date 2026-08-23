import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import type { FastifyInstance } from "fastify";
import { io as createClient, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@couple-os/contracts";
import { createCoupleStore, createDatabaseClient, createDateStore, createMovieDateStore } from "@couple-os/db";
import { buildApp } from "../src/app";
import { loadConfig } from "../src/config";

const silentConfig = loadConfig({ LOG_LEVEL: "silent", DEV_AUTH_ENABLED: "true" });

describe("realtime foundation", () => {
  let app: FastifyInstance;
  let port: number;
  let client: Socket<ServerToClientEvents, ClientToServerEvents>;

  beforeAll(async () => {
    app = await buildApp({
      config: silentConfig,
      database: createDatabaseClient(undefined),
      movieDates: createMovieDateStore(createDatabaseClient(undefined)),
      couples: createCoupleStore(createDatabaseClient(undefined)),
      dates: createDateStore(createDatabaseClient(undefined)),
    });
    await app.listen({ host: "127.0.0.1", port: 0 });
    port = (app.server.address() as AddressInfo).port;

    client = createClient(`http://127.0.0.1:${port}`, {
      transports: ["websocket"],
      auth: { devUser: "dev-user-aaa" },
    });
    await new Promise<void>((resolve, reject) => {
      client.once("connect", () => resolve());
      client.once("connect_error", reject);
    });
  });

  afterAll(async () => {
    client.disconnect();
    await app.close();
  });

  it("answers ping with pong using the typed event contract", async () => {
    const result = await new Promise<{ serverTime: string }>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("ack timed out")), 3000);
      client.emit("ping", { clientTime: new Date().toISOString() }, (payload) => {
        clearTimeout(timer);
        resolve(payload);
      });
    });

    expect(typeof result.serverTime).toBe("string");
    expect(new Date(result.serverTime).toISOString()).toBe(result.serverTime);
  });

  it("rejects room:join for a movie date the user is not a member of", async () => {
    const result = await new Promise<{ status: string; roomKey: string }>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("ack timed out")), 3000);
      client.emit("room:join", { roomKey: "no-such-date-1" }, (payload) => {
        clearTimeout(timer);
        resolve(payload);
      });
    });

    expect(result.status).toBe("rejected");
    expect(result.roomKey).toBe("no-such-date-1");
  });

  it("rejects a connection without a dev identity in dev open mode", async () => {
    const anon = createClient(`http://127.0.0.1:${port}`, { transports: ["websocket"] });
    const error = await new Promise<Error | null>((resolve) => {
      anon.once("connect_error", (err) => resolve(err));
      anon.once("connect", () => resolve(null));
      setTimeout(() => resolve(new Error("timed out")), 3000);
    });
    anon.disconnect();
    expect(error?.message).toBe("devUser identity required");
  });
});
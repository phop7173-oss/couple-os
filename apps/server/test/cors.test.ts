import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import type { FastifyInstance } from "fastify";
import { io as createClient } from "socket.io-client";
import { createCoupleStore, createDatabaseClient, createDateStore, createMovieDateStore } from "@couple-os/db";
import { buildApp } from "../src/app";
import { loadConfig } from "../src/config";

/**
 * Regression coverage for the web client fix (Expo web browser origin).
 *
 * The web client is the same Expo app rendered in a browser
 * (react-native-web). Browsers enforce CORS; the native app does not. If the
 * server does not allow the browser's origin, `fetch` to the API fails,
 * `fetchMyCouple()` throws, and the couple is reported as unreachable
 * ("Could not reach your couple space just now" + the "isn't connected yet"
 * header) — the exact web failure.
 *
 * Web Root Cause: the server's `CORS_ORIGIN` allow-list matched a port that
 * was not the Expo web origin, so cross-origin reads were blocked. The fix
 * reflects the request origin when no explicit allow-list is configured
 * (the documented local-development default), and existing deployments can
 * additionally list the Expo web origin explicitly.
 */

const DEV_USER_A = "user-alpha-01";
const DEV_USER_B = "user-bravo-01";

async function buildAppWith(corsOrigin: string[]): Promise<FastifyInstance> {
  const app = await buildApp({
    config: loadConfig({ LOG_LEVEL: "silent", DEV_AUTH_ENABLED: "true", CORS_ORIGIN: corsOrigin.join(",") }),
    database: createDatabaseClient(undefined),
    movieDates: createMovieDateStore(createDatabaseClient(undefined)),
    couples: createCoupleStore(createDatabaseClient(undefined)),
    dates: createDateStore(createDatabaseClient(undefined)),
  });
  await app.ready();
  await app.inject({
    method: "POST",
    url: "/couples",
    headers: { "x-couple-os-dev-user": DEV_USER_A },
    payload: { partnerAId: DEV_USER_A, partnerBId: DEV_USER_B },
  });
  return app;
}

describe("CORS for the web client", () => {
  describe("with no explicit CORS_ORIGIN (local dev default)", () => {
    let app: FastifyInstance;

    beforeAll(async () => {
      app = await buildAppWith([]);
    });

    afterAll(async () => {
      await app.close();
    });

    it("reflects any browser origin so the web client can read the API", async () => {
      const response = await app.inject({
        method: "GET",
        url: "/couple",
        headers: {
          "x-couple-os-dev-user": DEV_USER_A,
          origin: "http://localhost:8081",
        },
      });
      expect(response.statusCode).toBe(200);
      expect(response.headers["access-control-allow-origin"]).toBe("http://localhost:8081");
    });

    it("allows the PATCH preflight the browser sends for Movie Date readiness/media", async () => {
      // The browser pre-flights any non-simple request. `@fastify/cors` does
      // NOT reflect `Access-Control-Request-Method`; it serves its configured
      // methods list, so PATCH must be listed or readiness/media (both PATCH)
      // are blocked on the web client while the native app is unaffected.
      const response = await app.inject({
        method: "OPTIONS",
        url: "/movie-dates/some-id/readiness",
        headers: {
          origin: "http://localhost:8081",
          "access-control-request-method": "PATCH",
          "access-control-request-headers": "content-type, x-couple-os-dev-user",
        },
      });
      expect(response.statusCode).toBe(204);
      const allowMethods = String(response.headers["access-control-allow-methods"] ?? "");
      expect(allowMethods).toContain("PATCH");
      expect(allowMethods).toContain("GET");
      expect(String(response.headers["access-control-allow-headers"] ?? "")).toContain(
        "x-couple-os-dev-user",
      );
    });
  });

  describe("with an explicit CORS_ORIGIN allow-list", () => {
    let app: FastifyInstance;

    beforeAll(async () => {
      app = await buildAppWith(["http://localhost:3000", "http://localhost:8081"]);
    });

    afterAll(async () => {
      await app.close();
    });

    it("allows a listed origin (Expo web) and echoes it back", async () => {
      const response = await app.inject({
        method: "GET",
        url: "/couple",
        headers: {
          "x-couple-os-dev-user": DEV_USER_A,
          origin: "http://localhost:8081",
        },
      });
      expect(response.statusCode).toBe(200);
      expect(response.headers["access-control-allow-origin"]).toBe("http://localhost:8081");
    });

    it("does NOT set the allow-origin header for an unlisted origin (fail-closed)", async () => {
      const response = await app.inject({
        method: "GET",
        url: "/couple",
        headers: {
          "x-couple-os-dev-user": DEV_USER_A,
          origin: "http://evil.example.com",
        },
      });
      expect(response.statusCode).toBe(200);
      expect(response.headers["access-control-allow-origin"]).toBeUndefined();
    });
  });

  describe("realtime (websocket) CORS", () => {
    let app: FastifyInstance;
    let port: number;

    beforeAll(async () => {
      app = await buildAppWith(["http://localhost:8081"]);
      await app.listen({ host: "127.0.0.1", port: 0 });
      port = (app.server.address() as AddressInfo).port;
    });

    afterAll(async () => {
      await app.close();
    });

    it("rejects a websocket handshake from an origin not in the allow-list (fail-closed)", async () => {
      const client = createClient(`http://127.0.0.1:${port}`, {
        transports: ["polling", "websocket"],
        extraHeaders: { Origin: "http://evil.example.com" },
      });
      const error = await new Promise<string | null>((resolve) => {
        client.once("connect_error", (err) => resolve(err?.message ?? "error"));
        client.once("connect", () => resolve(null));
        setTimeout(() => resolve("timed out (connected)"), 4000);
      });
      client.disconnect();
      expect(error).not.toBeNull();
    });

    it("accepts a websocket handshake from an allow-listed origin", async () => {
      const client = createClient(`http://127.0.0.1:${port}`, {
        transports: ["polling", "websocket"],
        extraHeaders: { Origin: "http://localhost:8081" },
        auth: { devUser: DEV_USER_A },
      });
      const result = await new Promise<string | null>((resolve) => {
        client.once("connect_error", (err) => resolve(err?.message ?? "error"));
        client.once("connect", () => resolve(null));
        setTimeout(() => resolve("timed out (not connected)"), 4000);
      });
      client.disconnect();
      expect(result).toBeNull();
    });
  });
});

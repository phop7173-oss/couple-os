import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import type { FastifyInstance } from "fastify";
import { io as createClient, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@couple-os/contracts";
import { createCoupleStore, createDatabaseClient, createDateStore, createMovieDateStore } from "@couple-os/db";
import { buildApp } from "../src/app";
import { loadConfig } from "../src/config";
import { createTestTokenIssuer, type TestTokenIssuer } from "./helpers/token";

const DEV_USER_A = "user-alpha-01";
const DEV_USER_B = "user-bravo-01";

function devHeaders(userId: string): Record<string, string> {
  return { "x-couple-os-dev-user": userId };
}

function bearer(token: string): Record<string, string> {
  return { authorization: `Bearer ${token}` };
}

/**
 * Movie Date creation is couple-authorized (COUPLE-020): a Movie Date is
 * created for the authenticated user's couple, never for client-supplied
 * partner ids. Establishing the couple first lets auth-mode tests create a
 * Movie Date the way the product now requires.
 */
async function establishCouple(
  app: FastifyInstance,
  headers: Record<string, string>,
  partnerHeaders: Record<string, string>,
): Promise<void> {
  const response = await app.inject({
    method: "POST",
    url: "/couples",
    headers,
    payload: { partnerAId: DEV_USER_A, partnerBId: DEV_USER_B },
  });
  expect(response.statusCode).toBe(201);
  // Milestone 1: shared resources require an ACTIVE couple.
  const joined = await app.inject({ method: "POST", url: "/couple/join", headers: partnerHeaders });
  expect(joined.statusCode).toBe(200);
}

function makeApp(config: Parameters<typeof loadConfig>[0] = {}, authVerifier?: TestTokenIssuer["verifier"]) {
  return buildApp({
    config: loadConfig({ LOG_LEVEL: "silent", ...config }),
    database: createDatabaseClient(undefined),
    movieDates: createMovieDateStore(createDatabaseClient(undefined)),
    couples: createCoupleStore(createDatabaseClient(undefined)),
    dates: createDateStore(createDatabaseClient(undefined)),
    authVerifier,
  });
}

describe("authentication modes", () => {
  describe("closed mode (default: no provider, dev auth disabled)", () => {
    it("rejects protected requests with 401", async () => {
      const app = await makeApp();
      await app.ready();
      const response = await app.inject({ method: "GET", url: "/movie-dates/date-123456" });
      expect(response.statusCode).toBe(401);
      await app.close();
    });

    it("ignores the development identity header when dev auth is disabled", async () => {
      const app = await makeApp();
      await app.ready();
      const response = await app.inject({
        method: "GET",
        url: "/movie-dates/date-123456",
        headers: devHeaders(DEV_USER_A),
      });
      expect(response.statusCode).toBe(401);
      await app.close();
    });

    it("keeps the public health route available", async () => {
      const app = await makeApp();
      await app.ready();
      const response = await app.inject({ method: "GET", url: "/health" });
      expect(response.statusCode).toBe(200);
      await app.close();
    });
  });

  describe("dev mode (DEV_AUTH_ENABLED=true, no provider)", () => {
    it("honors the development identity header", async () => {
      const app = await makeApp({ DEV_AUTH_ENABLED: "true" });
      await app.ready();

      await establishCouple(app, devHeaders(DEV_USER_A), devHeaders(DEV_USER_B));

      const created = await app.inject({
        method: "POST",
        url: "/movie-dates",
        headers: devHeaders(DEV_USER_A),
        payload: { name: "Movie Night" },
      });
      expect(created.statusCode).toBe(201);
      await app.close();
    });

    it("still rejects requests without an identity", async () => {
      const app = await makeApp({ DEV_AUTH_ENABLED: "true" });
      await app.ready();
      const response = await app.inject({ method: "GET", url: "/movie-dates/date-123456" });
      expect(response.statusCode).toBe(401);
      await app.close();
    });
  });

  describe("provider configured without a JWKS URL (fail closed)", () => {
    it("rejects all protected requests, even with the dev header", async () => {
      const app = await makeApp({ AUTH_PROVIDER: "clerk", DEV_AUTH_ENABLED: "true" });
      await app.ready();
      const response = await app.inject({
        method: "GET",
        url: "/movie-dates/date-123456",
        headers: devHeaders(DEV_USER_A),
      });
      expect(response.statusCode).toBe(401);
      await app.close();
    });
  });

  describe("token mode (managed provider JWKS verification)", () => {
    let issuer: TestTokenIssuer;
    let app: FastifyInstance;

    beforeAll(async () => {
      issuer = await createTestTokenIssuer();
      app = await makeApp(
        { AUTH_PROVIDER: "test", AUTH_JWKS_URL: "https://test-provider.invalid/.well-known/jwks.json" },
        issuer.verifier,
      );
      await app.ready();
      const token = await issuer.sign(DEV_USER_A);
      const partnerToken = await issuer.sign(DEV_USER_B);
      await establishCouple(app, bearer(token), bearer(partnerToken));
    });

    afterAll(async () => {
      await app.close();
    });

    it("accepts a valid bearer token and rejects unauthenticated requests", async () => {
      const token = await issuer.sign(DEV_USER_A);

      const created = await app.inject({
        method: "POST",
        url: "/movie-dates",
        headers: bearer(token),
        payload: { name: "Movie Night" },
      });
      expect(created.statusCode).toBe(201);
      const id = (created.json() as { id: string }).id;

      const fetched = await app.inject({ method: "GET", url: `/movie-dates/${id}`, headers: bearer(token) });
      expect(fetched.statusCode).toBe(200);

      const noToken = await app.inject({ method: "GET", url: `/movie-dates/${id}` });
      expect(noToken.statusCode).toBe(401);
    });

    it("rejects an invalid or expired token", async () => {
      const response = await app.inject({
        method: "GET",
        url: "/movie-dates/date-123456",
        headers: bearer("not-a-real-jwt"),
      });
      expect(response.statusCode).toBe(401);

      const expired = await issuer.sign(DEV_USER_A, { expiresIn: "-1s" });
      const expiredResponse = await app.inject({
        method: "GET",
        url: "/movie-dates/date-123456",
        headers: bearer(expired),
      });
      expect(expiredResponse.statusCode).toBe(401);
    });

    it("rejects a token issued by a different issuer or for a different audience", async () => {
      const wrongIssuer = await issuer.sign(DEV_USER_A, { issuer: "https://evil.example" });
      const wrongIssuerResponse = await app.inject({
        method: "GET",
        url: "/movie-dates/date-123456",
        headers: bearer(wrongIssuer),
      });
      expect(wrongIssuerResponse.statusCode).toBe(401);

      const wrongAudience = await issuer.sign(DEV_USER_A, { audience: "some-other-app" });
      const wrongAudienceResponse = await app.inject({
        method: "GET",
        url: "/movie-dates/date-123456",
        headers: bearer(wrongAudience),
      });
      expect(wrongAudienceResponse.statusCode).toBe(401);
    });

    it("ignores the development identity header when a provider is configured", async () => {
      const response = await app.inject({
        method: "GET",
        url: "/movie-dates/date-123456",
        headers: devHeaders(DEV_USER_A),
      });
      expect(response.statusCode).toBe(401);
    });

    it("enforces couple membership with verified identities", async () => {
      const tokenA = await issuer.sign(DEV_USER_A);
      const tokenOther = await issuer.sign("user-other-01");

      const created = await app.inject({
        method: "POST",
        url: "/movie-dates",
        headers: bearer(tokenA),
        payload: { name: "Movie Night" },
      });
      const id = (created.json() as { id: string }).id;

      const forbidden = await app.inject({ method: "GET", url: `/movie-dates/${id}`, headers: bearer(tokenOther) });
      expect(forbidden.statusCode).toBe(403);
    });
  });
});

describe("realtime authentication", () => {
  let issuer: TestTokenIssuer;
  let app: FastifyInstance;
  let port: number;
  type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

  beforeAll(async () => {
    issuer = await createTestTokenIssuer();
    app = await makeApp(
      { AUTH_PROVIDER: "test", AUTH_JWKS_URL: "https://test-provider.invalid/.well-known/jwks.json" },
      issuer.verifier,
    );
    await app.listen({ host: "127.0.0.1", port: 0 });
    port = (app.server.address() as AddressInfo).port;
    const token = await issuer.sign(DEV_USER_A);
    const partnerToken = await issuer.sign(DEV_USER_B);
    await establishCouple(app, bearer(token), bearer(partnerToken));
  });

  afterAll(async () => {
    await app.close();
  });

  function connect(auth: Record<string, unknown>): Promise<ClientSocket> {
    const socket = createClient(`http://127.0.0.1:${port}`, { transports: ["websocket"], auth });
    return new Promise((resolve, reject) => {
      socket.once("connect", () => resolve(socket));
      socket.once("connect_error", (err) => reject(err));
    });
  }

  it("admits a socket presenting a valid bearer token", async () => {
    const token = await issuer.sign(DEV_USER_A);
    const socket = await connect({ token });
    socket.disconnect();
  });

  it("rejects a socket without a token, with a bad token, and with only a devUser", async () => {
    await expect(connect({})).rejects.toThrow("authentication required");
    await expect(connect({ token: "not-a-real-jwt" })).rejects.toThrow("authentication failed");
    await expect(connect({ devUser: DEV_USER_A })).rejects.toThrow("authentication required");
  });

  it("rejects a socket with a token for a different audience", async () => {
    const token = await issuer.sign(DEV_USER_A, { audience: "some-other-app" });
    await expect(connect({ token })).rejects.toThrow("authentication failed");
  });

  it("authorizes movie date room membership from the verified token subject", async () => {
    const tokenA = await issuer.sign(DEV_USER_A);
    const tokenOther = await issuer.sign("user-other-01");
    const socketA = await connect({ token: tokenA });
    const socketOther = await connect({ token: tokenOther });

    const created = await app.inject({
      method: "POST",
      url: "/movie-dates",
      headers: bearer(tokenA),
      payload: { name: "Movie Night" },
    });
    const id = (created.json() as { id: string }).id;

    const joinA = await new Promise<{ status: string }>((resolve) => {
      socketA.emit("room:join", { roomKey: id }, (result) => resolve(result));
    });
    const joinOther = await new Promise<{ status: string }>((resolve) => {
      socketOther.emit("room:join", { roomKey: id }, (result) => resolve(result));
    });

    expect(joinA.status).toBe("joined");
    expect(joinOther.status).toBe("rejected");

    socketA.disconnect();
    socketOther.disconnect();
  });
});
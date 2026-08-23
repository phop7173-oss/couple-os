import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { createCoupleStore, createDatabaseClient, createDateStore, createMovieDateStore } from "@couple-os/db";
import type { MovieDateView } from "@couple-os/shared";
import { buildApp } from "../src/app";
import { loadConfig } from "../src/config";

const silentConfig = loadConfig({ LOG_LEVEL: "silent", DEV_AUTH_ENABLED: "true" });
const DEV_USER_A = "user-alpha-01";
const DEV_USER_B = "user-bravo-01";

function devHeaders(userId: string): Record<string, string> {
  return { "x-couple-os-dev-user": userId };
}

describe("Movie Date readiness HTTP API", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp({
      config: silentConfig,
      database: createDatabaseClient(undefined),
      movieDates: createMovieDateStore(createDatabaseClient(undefined)),
      couples: createCoupleStore(createDatabaseClient(undefined)),
      dates: createDateStore(createDatabaseClient(undefined)),
    });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  async function createDate(): Promise<{ id: string }> {
    const response = await app.inject({
      method: "POST",
      url: "/movie-dates",
      headers: devHeaders(DEV_USER_A),
      payload: { name: "Movie Night", partnerAId: DEV_USER_A, partnerBId: DEV_USER_B },
    });
    expect(response.statusCode).toBe(201);
    const body = response.json() as MovieDateView;
    return { id: body.id };
  }

  it("creates a Movie Date with no partner ready", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/movie-dates",
      headers: devHeaders(DEV_USER_A),
      payload: { name: "Movie Night", partnerAId: DEV_USER_A, partnerBId: DEV_USER_B },
    });

    expect(response.statusCode).toBe(201);
    const body = response.json() as MovieDateView;
    expect(body.status).toBe("PENDING");
    expect(body.canStart).toBe(false);
    expect(body.partnerA.ready).toBe(false);
    expect(body.partnerB.ready).toBe(false);
  });

  it("requires an identity to create a Movie Date", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/movie-dates",
      payload: { name: "Movie Night", partnerAId: DEV_USER_A, partnerBId: DEV_USER_B },
    });
    expect(response.statusCode).toBe(401);
  });

  it("rejects creating a Movie Date the caller is not part of", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/movie-dates",
      headers: devHeaders("user-other-01"),
      payload: { name: "Movie Night", partnerAId: DEV_USER_A, partnerBId: DEV_USER_B },
    });
    expect(response.statusCode).toBe(403);
  });

  it("fails closed and ignores the dev header when a provider is configured without a JWKS URL", async () => {
    const providerApp = await buildApp({
      config: loadConfig({ LOG_LEVEL: "silent", AUTH_PROVIDER: "clerk", DEV_AUTH_ENABLED: "true" }),
      database: createDatabaseClient(undefined),
      movieDates: createMovieDateStore(createDatabaseClient(undefined)),
      couples: createCoupleStore(createDatabaseClient(undefined)),
      dates: createDateStore(createDatabaseClient(undefined)),
    });
    await providerApp.ready();

    const response = await providerApp.inject({
      method: "POST",
      url: "/movie-dates",
      headers: devHeaders(DEV_USER_A),
      payload: { name: "Movie Night", partnerAId: DEV_USER_A, partnerBId: DEV_USER_B },
    });
    expect(response.statusCode).toBe(401);
    await providerApp.close();
  });

  it("fetches the authoritative state for a member and the creator", async () => {
    const { id } = await createDate();

    const response = await app.inject({
      method: "GET",
      url: `/movie-dates/${id}`,
      headers: devHeaders(DEV_USER_B),
    });
    expect(response.statusCode).toBe(200);
    const body = response.json() as MovieDateView;
    expect(body.id).toBe(id);
    expect(body.status).toBe("PENDING");
  });

  it("rejects fetching a Movie Date for a non-member", async () => {
    const { id } = await createDate();
    const response = await app.inject({
      method: "GET",
      url: `/movie-dates/${id}`,
      headers: devHeaders("user-other-01"),
    });
    expect(response.statusCode).toBe(403);
  });

  it("returns 404 for a missing Movie Date", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/movie-dates/no-such-date-01",
      headers: devHeaders(DEV_USER_A),
    });
    expect(response.statusCode).toBe(404);
  });

  it("lets each partner set their own readiness and gates start until both are ready", async () => {
    const { id } = await createDate();

    const aReady = await app.inject({
      method: "PATCH",
      url: `/movie-dates/${id}/readiness`,
      headers: devHeaders(DEV_USER_A),
      payload: { ready: true },
    });
    expect(aReady.statusCode).toBe(200);
    const aBody = aReady.json() as MovieDateView;
    expect(aBody.partnerA.ready).toBe(true);
    expect(aBody.partnerB.ready).toBe(false);
    expect(aBody.status).toBe("PENDING");
    expect(aBody.canStart).toBe(false);

    const startTooEarly = await app.inject({
      method: "POST",
      url: `/movie-dates/${id}/start`,
      headers: devHeaders(DEV_USER_A),
    });
    expect(startTooEarly.statusCode).toBe(409);

    const bReady = await app.inject({
      method: "PATCH",
      url: `/movie-dates/${id}/readiness`,
      headers: devHeaders(DEV_USER_B),
      payload: { ready: true },
    });
    const bBody = bReady.json() as MovieDateView;
    expect(bBody.status).toBe("READY");
    expect(bBody.canStart).toBe(true);

    const start = await app.inject({
      method: "POST",
      url: `/movie-dates/${id}/start`,
      headers: devHeaders(DEV_USER_A),
    });
    expect(start.statusCode).toBe(200);
    const started = start.json() as MovieDateView;
    expect(started.status).toBe("STARTED");
    expect(started.canStart).toBe(false);
  });

  it("persists readiness across GET requests (refresh consistency)", async () => {
    const { id } = await createDate();
    await app.inject({
      method: "PATCH",
      url: `/movie-dates/${id}/readiness`,
      headers: devHeaders(DEV_USER_A),
      payload: { ready: true },
    });

    const response = await app.inject({
      method: "GET",
      url: `/movie-dates/${id}`,
      headers: devHeaders(DEV_USER_A),
    });
    const body = response.json() as MovieDateView;
    expect(body.partnerA.ready).toBe(true);
  });

  it("rejects readiness changes by a non-member", async () => {
    const { id } = await createDate();
    const response = await app.inject({
      method: "PATCH",
      url: `/movie-dates/${id}/readiness`,
      headers: devHeaders("user-other-01"),
      payload: { ready: true },
    });
    expect(response.statusCode).toBe(403);
  });

  it("rejects a readiness body missing the ready field", async () => {
    const { id } = await createDate();
    const response = await app.inject({
      method: "PATCH",
      url: `/movie-dates/${id}/readiness`,
      headers: devHeaders(DEV_USER_A),
      payload: {},
    });
    expect(response.statusCode).toBe(400);
  });
});
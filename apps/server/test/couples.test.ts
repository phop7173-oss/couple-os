import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { createCoupleStore, createDatabaseClient, createDateStore, createMovieDateStore } from "@couple-os/db";
import type { CoupleView } from "@couple-os/shared";
import { buildApp } from "../src/app";
import { loadConfig } from "../src/config";

const silentConfig = loadConfig({ LOG_LEVEL: "silent", DEV_AUTH_ENABLED: "true" });
const DEV_USER_A = "user-alpha-01";
const DEV_USER_B = "user-bravo-01";
const DEV_USER_OTHER = "user-other-01";

function devHeaders(userId: string): Record<string, string> {
  return { "x-couple-os-dev-user": userId };
}

describe("Couple identity HTTP API", () => {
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

  async function establishCouple(): Promise<CoupleView> {
    const response = await app.inject({
      method: "POST",
      url: "/couples",
      headers: devHeaders(DEV_USER_A),
      payload: { partnerAId: DEV_USER_A, partnerBId: DEV_USER_B },
    });
    expect(response.statusCode).toBe(201);
    return response.json() as CoupleView;
  }

  it("creates a couple with the minimum partner identities", async () => {
    const couple = await establishCouple();

    expect(couple.partnerA).toEqual({ id: DEV_USER_A });
    expect(couple.partnerB).toEqual({ id: DEV_USER_B });
    expect(couple.id).toBeTruthy();
  });

  it("requires an identity to create a couple", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/couples",
      payload: { partnerAId: DEV_USER_A, partnerBId: DEV_USER_B },
    });
    expect(response.statusCode).toBe(401);
  });

  it("rejects establishing a couple the caller is not part of", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/couples",
      headers: devHeaders(DEV_USER_OTHER),
      payload: { partnerAId: DEV_USER_A, partnerBId: DEV_USER_B },
    });
    expect(response.statusCode).toBe(403);
  });

  it("rejects a couple where both partners are the same user", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/couples",
      headers: devHeaders(DEV_USER_A),
      payload: { partnerAId: DEV_USER_A, partnerBId: DEV_USER_A },
    });
    expect(response.statusCode).toBe(400);
  });

  it("rejects a second couple when the caller already has one", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/couples",
      headers: devHeaders(DEV_USER_OTHER),
      payload: { partnerAId: DEV_USER_OTHER, partnerBId: DEV_USER_B },
    });
    expect(response.statusCode).toBe(409);
  });

  it("resolves the couple for either member through GET /couple", async () => {
    const forA = await app.inject({
      method: "GET",
      url: "/couple",
      headers: devHeaders(DEV_USER_A),
    });
    expect(forA.statusCode).toBe(200);
    const bodyA = forA.json() as CoupleView;
    expect(bodyA.partnerA.id).toBe(DEV_USER_A);

    const forB = await app.inject({
      method: "GET",
      url: "/couple",
      headers: devHeaders(DEV_USER_B),
    });
    expect(forB.statusCode).toBe(200);
    expect((forB.json() as CoupleView).partnerB.id).toBe(DEV_USER_B);
  });

  it("requires an identity to resolve the couple", async () => {
    const response = await app.inject({ method: "GET", url: "/couple" });
    expect(response.statusCode).toBe(401);
  });

  it("returns an honest NO_COUPLE state for a user without a couple", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/couple",
      headers: devHeaders(DEV_USER_OTHER),
    });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: { code: "NO_COUPLE", message: expect.stringContaining("not part of a couple") },
    });
  });
});
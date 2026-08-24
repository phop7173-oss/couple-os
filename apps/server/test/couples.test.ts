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
// Dedicated identities so lifecycle scenarios never interfere with the
// identity-suite state above (the in-memory store lives for the whole run).
const LIFECYCLE_A = "user-lifecycle-a";
const LIFECYCLE_B = "user-lifecycle-b";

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

  it("starts PENDING awaiting the partner who has not accepted yet", async () => {
    const view = await app.inject({
      method: "GET",
      url: "/couple",
      headers: devHeaders(DEV_USER_A),
    });
    expect(view.statusCode).toBe(200);
    const couple = view.json() as CoupleView;

    expect(couple.status).toBe("PENDING");
    expect(couple.awaitingPartnerId).toBe(DEV_USER_B);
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

describe("Couple membership lifecycle HTTP API", () => {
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

  function establish(headers: string, payload: { partnerAId: string; partnerBId: string }) {
    return app.inject({
      method: "POST",
      url: "/couples",
      headers: devHeaders(headers),
      payload,
    });
  }

  it("walks the full lifecycle: invite → accept → active for both partners", async () => {
    const created = await establish(LIFECYCLE_A, { partnerAId: LIFECYCLE_A, partnerBId: LIFECYCLE_B });
    expect(created.statusCode).toBe(201);
    const pending = created.json() as CoupleView;
    expect(pending.status).toBe("PENDING");
    expect(pending.awaitingPartnerId).toBe(LIFECYCLE_B);

    // Both partners see the pending state through their own membership.
    const seenByInvitee = await app.inject({
      method: "GET",
      url: "/couple",
      headers: devHeaders(LIFECYCLE_B),
    });
    expect(seenByInvitee.statusCode).toBe(200);
    expect((seenByInvitee.json() as CoupleView).status).toBe("PENDING");

    // The invited partner accepts their own membership.
    const joined = await app.inject({
      method: "POST",
      url: "/couple/join",
      headers: devHeaders(LIFECYCLE_B),
    });
    expect(joined.statusCode).toBe(200);
    const accepted = joined.json() as CoupleView;
    expect(accepted.status).toBe("ACTIVE");
    expect(accepted.awaitingPartnerId).toBeUndefined();

    const seenByCreator = await app.inject({
      method: "GET",
      url: "/couple",
      headers: devHeaders(LIFECYCLE_A),
    });
    expect((seenByCreator.json() as CoupleView).status).toBe("ACTIVE");
  });

  it("requires an identity to join", async () => {
    const response = await app.inject({ method: "POST", url: "/couple/join" });
    expect(response.statusCode).toBe(401);
  });

  it("rejects joining without any couple membership", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/couple/join",
      headers: devHeaders(DEV_USER_OTHER),
    });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: { code: "NO_COUPLE", message: expect.stringContaining("not part of a couple") },
    });
  });

  it("cannot be tricked into joining another couple by id — no couple id exists in the contract", async () => {
    // Join resolves the target couple only from authenticated membership, so
    // an outsider cannot name someone else's couple. Structural guarantee:
    // the route takes no couple identifier at all.
    const outsiderResponse = await app.inject({
      method: "POST",
      url: "/couple/join",
      headers: devHeaders(DEV_USER_OTHER),
    });
    expect(outsiderResponse.statusCode).toBe(404);

    const memberResponse = await app.inject({
      method: "POST",
      url: "/couple/join",
      headers: devHeaders(LIFECYCLE_A),
    });
    expect(memberResponse.statusCode).toBe(200);
    expect((memberResponse.json() as CoupleView).id).not.toBe("");
  });

  it("leaving dissolves the couple so stale sessions lose protected access", async () => {
    const left = await app.inject({
      method: "POST",
      url: "/couple/leave",
      headers: devHeaders(LIFECYCLE_B),
    });
    expect(left.statusCode).toBe(200);
    expect(left.json()).toEqual({ left: true });

    // Both partners return to the honest no-couple state — including the
    // partner who did not leave.
    for (const userId of [LIFECYCLE_A, LIFECYCLE_B]) {
      const view = await app.inject({
        method: "GET",
        url: "/couple",
        headers: devHeaders(userId),
      });
      expect(view.statusCode).toBe(404);
      expect(view.json()).toEqual({
        error: { code: "NO_COUPLE", message: expect.stringContaining("not part of a couple") },
      });
    }
  });

  it("rejects leaving when the caller has no couple", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/couple/leave",
      headers: devHeaders(DEV_USER_OTHER),
    });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: { code: "NO_COUPLE", message: expect.stringContaining("not part of a couple") },
    });
  });

  it("requires an identity to leave", async () => {
    const response = await app.inject({ method: "POST", url: "/couple/leave" });
    expect(response.statusCode).toBe(401);
  });

  it("prevents duplicate membership: a pending invite still blocks a second couple", async () => {
    const first = await establish(LIFECYCLE_A, { partnerAId: LIFECYCLE_A, partnerBId: LIFECYCLE_B });
    expect(first.statusCode).toBe(201);

    // B is only invited, not accepted — but one-active-relationship still holds.
    const conflicting = await establish(LIFECYCLE_B, {
      partnerAId: LIFECYCLE_B,
      partnerBId: DEV_USER_OTHER,
    });
    expect(conflicting.statusCode).toBe(409);
    expect(conflicting.json()).toEqual({
      error: { code: "COUPLE_EXISTS", message: expect.stringContaining("already part of a couple") },
    });

    // Cleanup keeps this suite order-independent.
    await app.inject({ method: "POST", url: "/couple/leave", headers: devHeaders(LIFECYCLE_A) });
  });

  it("allows re-establishment after leaving (membership fully removed)", async () => {
    const first = await establish(LIFECYCLE_A, { partnerAId: LIFECYCLE_A, partnerBId: LIFECYCLE_B });
    expect(first.statusCode).toBe(201);
    await app.inject({ method: "POST", url: "/couple/leave", headers: devHeaders(LIFECYCLE_A) });

    const second = await establish(LIFECYCLE_B, { partnerAId: LIFECYCLE_A, partnerBId: LIFECYCLE_B });
    expect(second.statusCode).toBe(201);
    expect(((await app.inject({ method: "GET", url: "/couple", headers: devHeaders(LIFECYCLE_A) })).json() as CoupleView).status).toBe("PENDING");

    await app.inject({ method: "POST", url: "/couple/leave", headers: devHeaders(LIFECYCLE_B) });
  });
});

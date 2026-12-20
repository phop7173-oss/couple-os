import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  createConnectionStore,
  createCoupleStore,
  createDatabaseClient,
  createDateStore,
  createMovieDateStore,
  type ConnectionStore,
} from "@couple-os/db";
import type { CoupleView, CreateInviteResponse } from "@couple-os/shared";
import { buildApp } from "../src/app";
import { loadConfig } from "../src/config";
import { generateInviteCode, hashInviteCode } from "../src/routes/connection";

// Milestone 1 — Couple Connection Core acceptance at the HTTP layer:
// invite pairing, third-user rejection, expiry/reuse/tamper rejection,
// disconnect revocation, device limit/revoke, profile, fail-closed prod.

const A = "user-conn-alpha";
const B = "user-conn-bravo";
const C = "user-conn-charlie";
const D = "user-conn-delta";

function dev(userId: string): Record<string, string> {
  return { "x-couple-os-dev-user": userId };
}

describe("connection core HTTP API", () => {
  let app: FastifyInstance;
  let connection: ConnectionStore;

  beforeAll(async () => {
    const database = createDatabaseClient(undefined);
    const couples = createCoupleStore(database);
    connection = createConnectionStore(database, couples);
    app = await buildApp({
      config: loadConfig({ LOG_LEVEL: "silent", DEV_AUTH_ENABLED: "true" }),
      database,
      movieDates: createMovieDateStore(database),
      couples,
      dates: createDateStore(database),
      connection,
    });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  async function createInvite(userId: string): Promise<CreateInviteResponse> {
    const response = await app.inject({
      method: "POST",
      url: "/couple/invites",
      headers: dev(userId),
    });
    expect(response.statusCode).toBe(201);
    return response.json() as CreateInviteResponse;
  }

  it("pairs two users end-to-end via a single-use invite code", async () => {
    const invite = await createInvite(A);
    expect(invite.code).toMatch(/^[0-9A-Z]{4}(-[0-9A-Z]{4}){3}$/);
    expect(invite.link).toContain(encodeURIComponent(invite.code));

    const accepted = await app.inject({
      method: "POST",
      url: "/couple/invites/accept",
      headers: dev(B),
      payload: { code: invite.link },
    });
    expect(accepted.statusCode).toBe(200);
    const couple = accepted.json() as CoupleView;
    expect(couple.status).toBe("ACTIVE");
    expect(couple.partnerA.id).toBe(A);
    expect(couple.partnerB.id).toBe(B);
    expect(couple.pairedAt).toBeTruthy();
  });

  it("rejects invite reuse by a third user", async () => {
    // A+B are paired; C creating an invite and D accepting works, but the
    // consumed A-invite code path is covered by reuse below with a fresh pair.
    const invite = await createInvite(C);
    const first = await app.inject({
      method: "POST",
      url: "/couple/invites/accept",
      headers: dev(D),
      payload: { code: invite.code },
    });
    expect(first.statusCode).toBe(200);

    const reuse = await app.inject({
      method: "POST",
      url: "/couple/invites/accept",
      headers: dev("user-conn-echo"),
      payload: { code: invite.code },
    });
    expect(reuse.statusCode).toBe(400);
  });

  it("rejects a third user joining an existing couple and paired users re-pairing", async () => {
    // A is already paired: creating another invite is refused.
    const create = await app.inject({
      method: "POST",
      url: "/couple/invites",
      headers: dev(A),
    });
    expect(create.statusCode).toBe(409);

    // E invites; A (already paired) cannot accept.
    const invite = await createInvite("user-conn-echo");
    const accept = await app.inject({
      method: "POST",
      url: "/couple/invites/accept",
      headers: dev(A),
      payload: { code: invite.code },
    });
    expect(accept.statusCode).toBe(409);
  });

  it("rejects self-accept, tampered codes, and expired invites", async () => {
    const invite = await createInvite("user-conn-foxtrot");
    const self = await app.inject({
      method: "POST",
      url: "/couple/invites/accept",
      headers: dev("user-conn-foxtrot"),
      payload: { code: invite.code },
    });
    expect(self.statusCode).toBe(403);

    const tampered = invite.code.replace(/.$/, invite.code.endsWith("0") ? "1" : "0");
    const bad = await app.inject({
      method: "POST",
      url: "/couple/invites/accept",
      headers: dev("user-conn-golf"),
      payload: { code: tampered },
    });
    expect(bad.statusCode).toBe(400);

    // Expired invite seeded directly in the store (hashed at rest).
    await connection.ensureUser({
      id: "user-conn-hotel",
      authProvider: "dev",
      authSubject: "user-conn-hotel",
    });
    const expiredCode = generateInviteCode();
    await connection.createInvite({
      id: "invite-expired-01",
      inviterUserId: "user-conn-hotel",
      codeHash: hashInviteCode(expiredCode),
      expiresAt: new Date(Date.now() - 1000).toISOString(),
    });
    const expired = await app.inject({
      method: "POST",
      url: "/couple/invites/accept",
      headers: dev("user-conn-golf"),
      payload: { code: expiredCode },
    });
    expect(expired.statusCode).toBe(400);
  });

  it("disconnect revokes shared access for both ex-partners immediately", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/movie-dates",
      headers: dev(A),
      payload: { name: "Before disconnect" },
    });
    expect(created.statusCode).toBe(201);
    const movieDateId = (created.json() as { id: string }).id;

    const date = await app.inject({
      method: "POST",
      url: "/dates",
      headers: dev(A),
      payload: { title: "Dinner", scheduledFor: "2026-12-31T19:30:00.000Z" },
    });
    expect(date.statusCode).toBe(201);

    const disconnected = await app.inject({
      method: "POST",
      url: "/couple/disconnect",
      headers: dev(B),
    });
    expect(disconnected.statusCode).toBe(200);

    for (const userId of [A, B]) {
      const couple = await app.inject({ method: "GET", url: "/couple", headers: dev(userId) });
      expect(couple.statusCode).toBe(404);
      const movie = await app.inject({
        method: "GET",
        url: `/movie-dates/${movieDateId}`,
        headers: dev(userId),
      });
      expect(movie.statusCode).toBe(403);
      const dates = await app.inject({ method: "GET", url: "/dates", headers: dev(userId) });
      expect(dates.statusCode).toBe(404);
      const list = await app.inject({ method: "GET", url: "/movie-dates", headers: dev(userId) });
      expect(list.statusCode).toBe(404);
    }

    // Both may pair again after disconnect.
    const invite = await createInvite(A);
    const rePaired = await app.inject({
      method: "POST",
      url: "/couple/invites/accept",
      headers: dev(B),
      payload: { code: invite.code },
    });
    expect(rePaired.statusCode).toBe(200);
    // The old Movie Date belongs to the disconnected couple, not the new one.
    const oldMovie = await app.inject({
      method: "GET",
      url: `/movie-dates/${movieDateId}`,
      headers: dev(A),
    });
    expect(oldMovie.statusCode).toBe(403);
  });

  it("enforces the 3-device limit, refreshes same installation, and revokes", async () => {
    const user = "user-conn-devices";
    const register = (installationId: string) =>
      app.inject({
        method: "POST",
        url: "/me/devices",
        headers: dev(user),
        payload: { installationId, name: "Android phone", platform: "android" },
      });

    const first = await register("install-device-0001");
    expect(first.statusCode).toBe(201);
    const firstId = (first.json() as { id: string }).id;

    // Same installation refreshes, does not consume a slot.
    const refreshed = await register("install-device-0001");
    expect(refreshed.statusCode).toBe(201);
    expect((refreshed.json() as { id: string }).id).toBe(firstId);

    expect((await register("install-device-0002")).statusCode).toBe(201);
    expect((await register("install-device-0003")).statusCode).toBe(201);
    const fourth = await register("install-device-0004");
    expect(fourth.statusCode).toBe(409);

    // Foreign revoke looks like missing.
    const foreign = await app.inject({
      method: "DELETE",
      url: `/me/devices/${firstId}`,
      headers: dev("user-conn-other"),
    });
    expect(foreign.statusCode).toBe(404);

    const revoked = await app.inject({
      method: "DELETE",
      url: `/me/devices/${firstId}`,
      headers: dev(user),
    });
    expect(revoked.statusCode).toBe(200);
    expect((revoked.json() as { revokedAt: string | null }).revokedAt).toBeTruthy();

    // A slot freed by revocation can be used again.
    expect((await register("install-device-0004")).statusCode).toBe(201);

    const list = await app.inject({ method: "GET", url: "/me/devices", headers: dev(user) });
    expect(list.statusCode).toBe(200);
    expect((list.json() as unknown[]).length).toBe(4);
  });

  it("lazy-provisions profile and updates name/timezone with validation", async () => {
    const user = "user-conn-profile";
    const me = await app.inject({ method: "GET", url: "/me", headers: dev(user) });
    expect(me.statusCode).toBe(200);
    expect((me.json() as { id: string }).id).toBe(user);

    const updated = await app.inject({
      method: "PATCH",
      url: "/me/profile",
      headers: dev(user),
      payload: { displayName: "Himura", timezone: "Asia/Yangon" },
    });
    expect(updated.statusCode).toBe(200);
    expect((updated.json() as { displayName: string }).displayName).toBe("Himura");

    const badTz = await app.inject({
      method: "PATCH",
      url: "/me/profile",
      headers: dev(user),
      payload: { timezone: "Mars/Olympus" },
    });
    expect(badTz.statusCode).toBe(400);
  });

  it("requires authentication for connection routes", async () => {
    for (const url of ["/me", "/me/devices"]) {
      const response = await app.inject({ method: "GET", url });
      expect(response.statusCode).toBe(401);
    }
    const invite = await app.inject({ method: "POST", url: "/couple/invites" });
    expect(invite.statusCode).toBe(401);
  });
});

describe("fail-closed production config", () => {
  it("refuses dev auth in production", () => {
    expect(() =>
      loadConfig({ NODE_ENV: "production", DEV_AUTH_ENABLED: "true" }),
    ).toThrow(/DEV_AUTH_ENABLED/);
  });

  it("requires issuer pinning and https JWKS in production", () => {
    expect(() =>
      loadConfig({
        NODE_ENV: "production",
        AUTH_JWKS_URL: "https://example.accounts.dev/.well-known/jwks.json",
      }),
    ).toThrow(/AUTH_ISSUER/);
    expect(() =>
      loadConfig({
        NODE_ENV: "production",
        AUTH_JWKS_URL: "http://example.accounts.dev/.well-known/jwks.json",
        AUTH_ISSUER: "https://example.accounts.dev",
      }),
    ).toThrow(/https/);
  });
});

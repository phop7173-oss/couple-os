import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { createCoupleStore, createDatabaseClient, createDateStore, createMovieDateStore } from "@couple-os/db";
import type { MovieDateView } from "@couple-os/shared";
import { buildApp } from "../src/app";
import { loadConfig } from "../src/config";

const silentConfig = loadConfig({ LOG_LEVEL: "silent", DEV_AUTH_ENABLED: "true" });
const DEV_USER_A = "user-alpha-01";
const DEV_USER_B = "user-bravo-01";
const DEV_USER_C = "user-charlie-01";
const DEV_USER_D = "user-delta-01";

function devHeaders(userId: string): Record<string, string> {
  return { "x-couple-os-dev-user": userId };
}

async function establishCouple(
  app: FastifyInstance,
  creator: string,
  partner: string,
): Promise<void> {
  const response = await app.inject({
    method: "POST",
    url: "/couples",
    headers: devHeaders(creator),
    payload: { partnerAId: creator, partnerBId: partner },
  });
  expect(response.statusCode).toBe(201);
  // Milestone 1: shared resources require an ACTIVE couple, so the partner accepts membership.
  const joined = await app.inject({
    method: "POST",
    url: "/couple/join",
    headers: devHeaders(partner),
  });
  expect(joined.statusCode).toBe(200);
}

describe("Movie Date creation & readiness HTTP API", () => {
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
    await establishCouple(app, DEV_USER_A, DEV_USER_B);
  });

  afterAll(async () => {
    await app.close();
  });

  async function createDate(): Promise<{ id: string }> {
    const response = await app.inject({
      method: "POST",
      url: "/movie-dates",
      headers: devHeaders(DEV_USER_A),
      payload: { name: "Movie Night" },
    });
    expect(response.statusCode).toBe(201);
    const body = response.json() as MovieDateView;
    return { id: body.id };
  }

  it("creates a Movie Date owned by the caller's couple with no partner ready", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/movie-dates",
      headers: devHeaders(DEV_USER_A),
      payload: { name: "Movie Night" },
    });

    expect(response.statusCode).toBe(201);
    const body = response.json() as MovieDateView;
    expect(body.status).toBe("PENDING");
    expect(body.canStart).toBe(false);
    expect(body.partnerA.ready).toBe(false);
    expect(body.partnerB.ready).toBe(false);
    // The two partners are resolved from the caller's couple membership.
    expect(body.partnerA.id).toBe(DEV_USER_A);
    expect(body.partnerB.id).toBe(DEV_USER_B);
  });

  it("derives the same partners from either member of the couple", async () => {
    const byB = await app.inject({
      method: "POST",
      url: "/movie-dates",
      headers: devHeaders(DEV_USER_B),
      payload: { name: "Their Night" },
    });
    expect(byB.statusCode).toBe(201);
    const body = byB.json() as MovieDateView;
    expect(body.partnerA.id).toBe(DEV_USER_A);
    expect(body.partnerB.id).toBe(DEV_USER_B);
  });

  it("requires an identity to create a Movie Date", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/movie-dates",
      payload: { name: "Movie Night" },
    });
    expect(response.statusCode).toBe(401);
  });

  it("rejects creation for a user without a couple (honest NO_COUPLE)", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/movie-dates",
      headers: devHeaders("user-other-01"),
      payload: { name: "Movie Night" },
    });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: { code: "NO_COUPLE", message: expect.stringContaining("not part of a couple") },
    });
  });

  it("rejects invalid names with a structured 400 before any persistence", async () => {
    for (const body of [{}, { name: "" }, { name: "x".repeat(121) }]) {
      const response = await app.inject({
        method: "POST",
        url: "/movie-dates",
        headers: devHeaders(DEV_USER_A),
        payload: body,
      });
      expect(response.statusCode, `expected 400 for ${JSON.stringify(body)}`).toBe(400);
      expect(response.json().error.code).toBeTruthy();
    }
  });

  it("ignores client-supplied partner ids — partners always come from membership", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/movie-dates",
      headers: devHeaders(DEV_USER_A),
      // A hostile client names other users as the partners.
      payload: {
        name: "Sneaky Night",
        partnerAId: "user-other-01",
        partnerBId: "user-other-02",
      },
    });
    expect(response.statusCode).toBe(201);
    const body = response.json() as MovieDateView;
    expect(body.partnerA.id).toBe(DEV_USER_A);
    expect(body.partnerB.id).toBe(DEV_USER_B);
  });

  it("keeps couples isolated: a second couple creates Movie Dates only for itself", async () => {
    await establishCouple(app, DEV_USER_C, DEV_USER_D);

    const created = await app.inject({
      method: "POST",
      url: "/movie-dates",
      headers: devHeaders(DEV_USER_C),
      payload: { name: "Their Own Night" },
    });
    expect(created.statusCode).toBe(201);
    const theirs = created.json() as MovieDateView;
    expect(theirs.partnerA.id).toBe(DEV_USER_C);
    expect(theirs.partnerB.id).toBe(DEV_USER_D);

    // The other couple cannot read it.
    const foreign = await app.inject({
      method: "GET",
      url: `/movie-dates/${theirs.id}`,
      headers: devHeaders(DEV_USER_A),
    });
    expect(foreign.statusCode).toBe(403);

    // Both partners of the owning couple can.
    for (const partner of [DEV_USER_C, DEV_USER_D]) {
      const own = await app.inject({
        method: "GET",
        url: `/movie-dates/${theirs.id}`,
        headers: devHeaders(partner),
      });
      expect(own.statusCode, `expected success for ${partner}`).toBe(200);
    }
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

  it("rejects a malformed :id param with 400 before any store lookup", async () => {
    const tooShort = await app.inject({
      method: "GET",
      url: "/movie-dates/abc",
      headers: devHeaders(DEV_USER_A),
    });
    expect(tooShort.statusCode).toBe(400);
    const badChar = await app.inject({
      method: "GET",
      url: "/movie-dates/date@id-0001",
      headers: devHeaders(DEV_USER_A),
    });
    expect(badChar.statusCode).toBe(400);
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
      payload: { name: "Movie Night" },
    });
    expect(response.statusCode).toBe(401);
    await providerApp.close();
  });

  it("couples media fixing, readiness and start: no media fixed means no start", async () => {
    const { id } = await createDate();

    // Both partners mark ready, but no media is fixed — the date stays PENDING
    // and cannot start. This is the core COUPLE-format coupling: a Movie Date
    // is never ready to watch without a fixed film.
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

    const bReady = await app.inject({
      method: "PATCH",
      url: `/movie-dates/${id}/readiness`,
      headers: devHeaders(DEV_USER_B),
      payload: { ready: true },
    });
    const bBody = bReady.json() as MovieDateView;
    expect(bBody.partnerA.ready).toBe(true);
    expect(bBody.partnerB.ready).toBe(true);
    // Both ready but no fixed media → still not ready to start.
    expect(bBody.status).toBe("PENDING");
    expect(bBody.canStart).toBe(false);

    const noMediaStart = await app.inject({
      method: "POST",
      url: `/movie-dates/${id}/start`,
      headers: devHeaders(DEV_USER_A),
    });
    expect(noMediaStart.statusCode).toBe(409);
  });

  it("starts only after the creator fixes media and both partners are ready", async () => {
    const { id } = await createDate();

    // The creator (Partner A) fixes the movie — this makes them ready.
    const fix = await app.inject({
      method: "PATCH",
      url: `/movie-dates/${id}/media`,
      headers: devHeaders(DEV_USER_A),
      payload: {
        id: "fp-abc123",
        filename: "movie.mp4",
        mimeType: "video/mp4",
        duration: 5400,
        size: 100,
      },
    });
    expect(fix.statusCode).toBe(200);
    const fixBody = fix.json() as MovieDateView;
    expect(fixBody.mediaSource?.filename).toBe("movie.mp4");
    expect(fixBody.partnerA.ready).toBe(true);
    expect(fixBody.canStart).toBe(false);

    // Partner marks ready → READY and canStart.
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

  it("lists a couple's own Movie Dates for either partner, but never a foreign couple's", async () => {
    const before = await app.inject({
      method: "GET",
      url: "/movie-dates",
      headers: devHeaders(DEV_USER_A),
    });
    expect(before.statusCode).toBe(200);
    const baseCount = (before.json() as MovieDateView[]).length;

    const created = await app.inject({
      method: "POST",
      url: "/movie-dates",
      headers: devHeaders(DEV_USER_B),
      payload: { name: "Listable Night" },
    });
    expect(created.statusCode).toBe(201);
    const createdId = (created.json() as MovieDateView).id;

    // Both partners of the owning couple see the same list, including it.
    for (const partner of [DEV_USER_A, DEV_USER_B]) {
      const response = await app.inject({
        method: "GET",
        url: "/movie-dates",
        headers: devHeaders(partner),
      });
      expect(response.statusCode).toBe(200);
      const list = response.json() as MovieDateView[];
      expect(list.length).toBe(baseCount + 1);
      expect(list.some((view) => view.id === createdId)).toBe(true);
      // Creation ordering is preserved (newest last).
      const newest = list[list.length - 1];
      expect(newest?.id).toBe(createdId);
    }

    // A user from a different couple must not see this couple's Movie Dates.
    const foreign = await app.inject({
      method: "GET",
      url: "/movie-dates",
      headers: devHeaders(DEV_USER_C),
    });
    expect(foreign.statusCode).toBe(200);
    const foreignList = foreign.json() as MovieDateView[];
    expect(foreignList.some((view) => view.id === createdId)).toBe(false);
  });

  it("returns an honest NO_COUPLE for a user without a couple when listing", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/movie-dates",
      headers: devHeaders("user-solo-01"),
    });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: { code: "NO_COUPLE", message: expect.stringContaining("not part of a couple") },
    });
  });

  it("requires an identity to list Movie Dates", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/movie-dates",
    });
    expect(response.statusCode).toBe(401);
  });

  describe("fixed media source (PATCH /movie-dates/:id/media)", () => {
    const media = {
      id: "fp-abc123",
      filename: "movie.mp4",
      mimeType: "video/mp4",
      duration: 5400,
      size: 1_234_567_890,
    };

    it("lets the creator fix the media source once and returns it in the view", async () => {
      const { id } = await createDate();
      const response = await app.inject({
        method: "PATCH",
        url: `/movie-dates/${id}/media`,
        headers: devHeaders(DEV_USER_A),
        payload: media,
      });
      expect(response.statusCode).toBe(200);
      const body = response.json() as MovieDateView;
      expect(body.mediaSource).toEqual(media);
      // Choosing the fixed movie marks the creator ready immediately.
      expect(body.partnerA.ready).toBe(true);
    });

    it("persists the fixed media across reads", async () => {
      const { id } = await createDate();
      await app.inject({
        method: "PATCH",
        url: `/movie-dates/${id}/media`,
        headers: devHeaders(DEV_USER_A),
        payload: media,
      });
      const fetched = await app.inject({
        method: "GET",
        url: `/movie-dates/${id}`,
        headers: devHeaders(DEV_USER_B),
      });
      expect(fetched.statusCode).toBe(200);
      expect((fetched.json() as MovieDateView).mediaSource).toEqual(media);
    });

    it("rejects a second media selection (media is fixed)", async () => {
      const { id } = await createDate();
      await app.inject({
        method: "PATCH",
        url: `/movie-dates/${id}/media`,
        headers: devHeaders(DEV_USER_A),
        payload: media,
      });
      const second = await app.inject({
        method: "PATCH",
        url: `/movie-dates/${id}/media`,
        headers: devHeaders(DEV_USER_A),
        payload: media,
      });
      expect(second.statusCode).toBe(409);
    });

    it("lets either partner fix the media source and marks them ready", async () => {
      const { id } = await createDate();
      const response = await app.inject({
        method: "PATCH",
        url: `/movie-dates/${id}/media`,
        headers: devHeaders(DEV_USER_B),
        payload: media,
      });
      expect(response.statusCode).toBe(200);
      const body = response.json() as MovieDateView;
      expect(body.mediaSource).toEqual(media);
      // Choosing the fixed movie marks the selecting partner ready immediately.
      expect(body.partnerB.ready).toBe(true);
    });

    it("rejects a media body missing the id", async () => {
      const { id } = await createDate();
      const response = await app.inject({
        method: "PATCH",
        url: `/movie-dates/${id}/media`,
        headers: devHeaders(DEV_USER_A),
        payload: { filename: "x.mp4" },
      });
      expect(response.statusCode).toBe(400);
    });
  });
});
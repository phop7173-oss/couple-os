import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { createCoupleStore, createDatabaseClient, createDateStore, createMovieDateStore } from "@couple-os/db";
import type { DateView } from "@couple-os/shared";
import { buildApp } from "../src/app";
import { loadConfig } from "../src/config";

const silentConfig = loadConfig({ LOG_LEVEL: "silent", DEV_AUTH_ENABLED: "true" });

// Dedicated identities so date scenarios never interfere with the other
// identity suites (each app instance owns a fresh in-memory store).
const USER_A = "user-dates-a1";
const USER_B = "user-dates-b2";
const USER_C = "user-dates-c3";
const USER_D = "user-dates-d4";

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

describe("Shared dates HTTP API", () => {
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
    await establishCouple(app, USER_A, USER_B);
  });

  afterAll(async () => {
    await app.close();
  });

  function createDate(userId: string, body: Record<string, unknown>) {
    return app.inject({
      method: "POST",
      url: "/dates",
      headers: devHeaders(userId),
      payload: body,
    });
  }

  it("requires an identity to create a date", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/dates",
      payload: { title: "Dinner", scheduledFor: "2026-12-31T19:30:00.000Z" },
    });
    expect(response.statusCode).toBe(401);
  });

  it("requires an identity to list dates", async () => {
    const response = await app.inject({ method: "GET", url: "/dates" });
    expect(response.statusCode).toBe(401);
  });

  it("returns the honest NO_COUPLE state for a user without a couple", async () => {
    for (const method of ["POST", "GET"] as const) {
      const response = await app.inject({
        method,
        url: "/dates",
        headers: devHeaders("user-no-couple-01"),
        ...(method === "POST"
          ? { payload: { title: "Dinner", scheduledFor: "2026-12-31T19:30:00.000Z" } }
          : {}),
      });
      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual({
        error: { code: "NO_COUPLE", message: expect.stringContaining("not part of a couple") },
      });
    }
  });

  it("creates a valid date owned by the caller's couple (never client-chosen)", async () => {
    const response = await createDate(USER_A, {
      title: "Anniversary dinner",
      scheduledFor: "2026-12-31T19:30:00.000Z",
      notes: "Reserve the corner table",
    });
    expect(response.statusCode).toBe(201);

    const view = response.json() as DateView;
    expect(view.title).toBe("Anniversary dinner");
    expect(view.scheduledFor).toBe("2026-12-31T19:30:00.000Z");
    expect(view.notes).toBe("Reserve the corner table");
    expect(view.status).toBe("PLANNED");
    expect(view.createdAt).toBe(view.updatedAt);
    expect(view.id).toBeTruthy();

    // The owning couple is resolved server-side from membership.
    const myCouple = await app.inject({ method: "GET", url: "/couple", headers: devHeaders(USER_A) });
    expect(view.coupleId).toBe((myCouple.json() as { id: string }).id);
  });

  it("rejects invalid bodies with a structured 400 before any persistence", async () => {
    const invalidBodies = [
      { title: "", scheduledFor: "2026-12-31T19:30:00.000Z" },
      { title: "x".repeat(121), scheduledFor: "2026-12-31T19:30:00.000Z" },
      { scheduledFor: "2026-12-31T19:30:00.000Z" },
      { title: "Dinner", scheduledFor: "2026-12-31 19:30" },
      { title: "Dinner" },
      {
        title: "Dinner",
        scheduledFor: "2026-12-31T19:30:00.000Z",
        notes: "x".repeat(1001),
      },
    ];

    for (const body of invalidBodies) {
      const before = await app.inject({ method: "GET", url: "/dates", headers: devHeaders(USER_A) });
      const response = await createDate(USER_A, body);
      expect(response.statusCode, `expected 400 for ${JSON.stringify(body)}`).toBe(400);
      expect(response.json().error.code).toBeTruthy();

      // Nothing invalid may reach storage.
      const after = await app.inject({ method: "GET", url: "/dates", headers: devHeaders(USER_A) });
      expect(after.json()).toEqual(before.json());
    }
  });

  it("lists the couple's dates ordered by scheduled time with optional notes omitted", async () => {
    const later = await createDate(USER_B, {
      title: "Museum visit",
      scheduledFor: "2027-02-14T10:00:00.000Z",
    });
    expect(later.statusCode).toBe(201);

    const earlier = await createDate(USER_A, {
      title: "Movie night",
      scheduledFor: "2027-01-01T20:00:00.000Z",
    });
    expect(earlier.statusCode).toBe(201);

    const listed = await app.inject({ method: "GET", url: "/dates", headers: devHeaders(USER_B) });
    expect(listed.statusCode).toBe(200);
    const dates = listed.json() as DateView[];
    expect(dates.map((date) => date.title)).toEqual(["Anniversary dinner", "Movie night", "Museum visit"]);
    expect(dates.every((date) => typeof date.status === "string")).toBe(true);
  });

  it("shares dates between both partners of one couple", async () => {
    const seenByA = await app.inject({ method: "GET", url: "/dates", headers: devHeaders(USER_A) });
    const seenByB = await app.inject({ method: "GET", url: "/dates", headers: devHeaders(USER_B) });
    expect(seenByA.json()).toEqual(seenByB.json());
  });

  it("ignores a client-supplied couple id — ownership always comes from membership", async () => {
    const myCouple = await app.inject({ method: "GET", url: "/couple", headers: devHeaders(USER_A) });
    const realCoupleId = (myCouple.json() as { id: string }).id;

    const response = await createDate(USER_A, {
      title: "Sneaky picnic",
      scheduledFor: "2027-04-01T12:00:00.000Z",
      // A hostile client names a couple it does not belong to.
      coupleId: "couple-other-9",
    });
    expect([201, 400]).toContain(response.statusCode);

    if (response.statusCode === 201) {
      // Accepted bodies are stripped of foreign fields and owned by the
      // caller's own membership — never by the supplied id.
      expect((response.json() as DateView).coupleId).toBe(realCoupleId);
    }

    const listed = await app.inject({ method: "GET", url: "/dates", headers: devHeaders(USER_A) });
    for (const date of listed.json() as DateView[]) {
      expect(date.coupleId).toBe(realCoupleId);
    }
  });

  it("keeps couples isolated: another couple can neither see nor attach to foreign dates", async () => {
    await establishCouple(app, USER_C, USER_D);

    const createdForC = await createDate(USER_C, {
      title: "Their own picnic",
      scheduledFor: "2027-03-20T12:00:00.000Z",
    });
    expect(createdForC.statusCode).toBe(201);
    expect((createdForC.json() as DateView).title).toBe("Their own picnic");

    // C and D see only their own dates.
    const seenByC = await app.inject({ method: "GET", url: "/dates", headers: devHeaders(USER_C) });
    const datesC = seenByC.json() as DateView[];
    expect(datesC.map((date) => date.title)).toEqual(["Their own picnic"]);

    // A's list never contains C's date.
    const seenByA = await app.inject({ method: "GET", url: "/dates", headers: devHeaders(USER_A) });
    const titlesA = (seenByA.json() as DateView[]).map((date) => date.title);
    expect(titlesA).not.toContain("Their own picnic");
  });

  it("requires an identity to retrieve one date", async () => {
    const response = await app.inject({ method: "GET", url: "/dates/no-such-date" });
    expect(response.statusCode).toBe(401);
  });

  it("answers single-date retrieval with NO_COUPLE for a user without a couple", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/dates/some-date",
      headers: devHeaders("user-no-couple-02"),
    });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: { code: "NO_COUPLE", message: expect.stringContaining("not part of a couple") },
    });
  });

  it("retrieves one date for each partner of the owning couple", async () => {
    const created = await createDate(USER_A, {
      title: "Stargazing walk",
      scheduledFor: "2027-05-05T21:30:00.000Z",
      notes: "Bring the good blanket",
    });
    expect(created.statusCode).toBe(201);
    const { id } = created.json() as DateView;

    for (const viewer of [USER_A, USER_B]) {
      const response = await app.inject({
        method: "GET",
        url: `/dates/${id}`,
        headers: devHeaders(viewer),
      });
      expect(response.statusCode, `expected success for ${viewer}`).toBe(200);
      const view = response.json() as DateView;
      expect(view.id).toBe(id);
      expect(view.title).toBe("Stargazing walk");
      expect(view.scheduledFor).toBe("2027-05-05T21:30:00.000Z");
      expect(view.notes).toBe("Bring the good blanket");
      expect(view.status).toBe("PLANNED");
    }
  });

  it("answers an unknown date id with an honest 404 DATE_NOT_FOUND", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/dates/date-never-created",
      headers: devHeaders(USER_A),
    });
    expect(response.statusCode).toBe(404);
    expect(response.json().error.code).toBe("DATE_NOT_FOUND");
  });

  it("never reveals another couple's date: foreign ids get the identical DATE_NOT_FOUND", async () => {
    // A fresh second couple owns a date that USER_A must not discover.
    await establishCouple(app, "user-dates-e5", "user-dates-f6");
    const theirs = await createDate("user-dates-e5", {
      title: "Their secret dinner",
      scheduledFor: "2027-06-06T19:00:00.000Z",
    });
    expect(theirs.statusCode).toBe(201);
    const foreignId = (theirs.json() as DateView).id;

    const response = await app.inject({
      method: "GET",
      url: `/dates/${foreignId}`,
      headers: devHeaders(USER_A),
    });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: { code: "DATE_NOT_FOUND", message: expect.any(String) },
    });

    // Ownership is resolved from membership alone — no client hint can help.
    expect((response.json() as { error: { message: string } }).error.message).toContain(
      "does not exist in your shared space",
    );
  });
});

describe("Shared date status transitions (COUPLE-018)", () => {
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
    await establishCouple(app, USER_A, USER_B);
    await establishCouple(app, USER_C, USER_D);
  });

  afterAll(async () => {
    await app.close();
  });

  function patchStatus(userId: string, dateId: string, status?: string | unknown) {
    return app.inject({
      method: "PATCH",
      url: `/dates/${dateId}/status`,
      headers: devHeaders(userId),
      ...(status === undefined ? {} : { payload: { status } }),
    });
  }

  async function createOwnedDate(creator: string): Promise<DateView> {
    const response = await app.inject({
      method: "POST",
      url: "/dates",
      headers: devHeaders(creator),
      payload: {
        title: `Status probe ${Math.random().toString(36).slice(2)}`,
        scheduledFor: "2027-07-07T19:00:00.000Z",
        location: "Riverside park",
      },
    });
    expect(response.statusCode).toBe(201);
    return response.json() as DateView;
  }

  it("requires an identity to change a status", async () => {
    const created = await createOwnedDate(USER_A);
    const response = await app.inject({
      method: "PATCH",
      url: `/dates/${created.id}/status`,
      payload: { status: "ACTIVE" },
    });
    expect(response.statusCode).toBe(401);
  });

  it("answers the transition request with NO_COUPLE for a user without a couple", async () => {
    const response = await patchStatus("user-no-couple-status", "some-date", "ACTIVE");
    expect(response.statusCode).toBe(404);
    expect(response.json().error.code).toBe("NO_COUPLE");
  });

  it("keeps unknown and foreign dates indistinguishable on the write path", async () => {
    const foreign = await createOwnedDate(USER_C);

    for (const target of ["date-never-created", foreign.id]) {
      const response = await patchStatus(USER_A, target, "ACTIVE");
      expect(response.statusCode, `expected identical 404 for ${target}`).toBe(404);
      expect(response.json()).toEqual({
        error: { code: "DATE_NOT_FOUND", message: expect.stringContaining("your shared space") },
      });
    }

    // The foreign date was never touched by USER_A's attempts.
    const stillTheirs = await app.inject({
      method: "GET",
      url: `/dates/${foreign.id}`,
      headers: devHeaders(USER_C),
    });
    expect((stillTheirs.json() as DateView).status).toBe("PLANNED");
  });

  it("rejects arbitrary client-supplied statuses with 400 before any persistence", async () => {
    const created = await createOwnedDate(USER_A);
    for (const status of ["STARTED", "planned", "", 42]) {
      const response = await patchStatus(USER_A, created.id, status);
      expect(response.statusCode, `expected 400 for ${JSON.stringify(status)}`).toBe(400);
      expect(response.json().error.code).toBeTruthy();
    }
    // The date is unchanged after every rejected request.
    const after = await app.inject({
      method: "GET",
      url: `/dates/${created.id}`,
      headers: devHeaders(USER_A),
    });
    expect((after.json() as DateView).status).toBe("PLANNED");
  });

  it("rejects an invalid transition with 409 and leaves the state untouched", async () => {
    const created = await createOwnedDate(USER_A);

    // PLANNED → COMPLETED skips the ACTIVE stage.
    const skipped = await patchStatus(USER_A, created.id, "COMPLETED");
    expect(skipped.statusCode).toBe(409);
    expect(skipped.json().error.code).toBe("INVALID_STATUS_TRANSITION");

    // Terminal states have no outgoing transitions.
    const cancelled = await patchStatus(USER_B, created.id, "CANCELLED");
    expect(cancelled.statusCode).toBe(200);
    expect((cancelled.json() as DateView).status).toBe("CANCELLED");

    for (const attempted of ["PLANNED", "ACTIVE", "COMPLETED"]) {
      const revived = await patchStatus(USER_A, created.id, attempted);
      expect(revived.statusCode, `expected 409 reviving via ${attempted}`).toBe(409);
      expect(revived.json().error.code).toBe("INVALID_STATUS_TRANSITION");
    }

    const after = await app.inject({
      method: "GET",
      url: `/dates/${created.id}`,
      headers: devHeaders(USER_B),
    });
    expect((after.json() as DateView).status).toBe("CANCELLED");
  });

  it("walks the full happy lifecycle PLANNED → ACTIVE → COMPLETED", async () => {
    const created = await createOwnedDate(USER_B);
    expect(created.status).toBe("PLANNED");

    const activated = await patchStatus(USER_B, created.id, "ACTIVE");
    expect(activated.statusCode).toBe(200);
    const activeView = activated.json() as DateView;
    expect(activeView.status).toBe("ACTIVE");
    expect(activeView.updatedAt >= activeView.createdAt).toBe(true);

    const completed = await patchStatus(USER_A, created.id, "COMPLETED");
    expect(completed.statusCode).toBe(200);
    const completedView = completed.json() as DateView;
    expect(completedView.status).toBe("COMPLETED");
    expect(completedView.location).toBe("Riverside park");
    expect(completedView.updatedAt >= activeView.updatedAt).toBe(true);

    // Both partners see the final server truth through the read paths.
    for (const viewer of [USER_A, USER_B]) {
      const seen = await app.inject({
        method: "GET",
        url: `/dates/${created.id}`,
        headers: devHeaders(viewer),
      });
      expect((seen.json() as DateView).status).toBe("COMPLETED");
    }
    const listed = await app.inject({ method: "GET", url: "/dates", headers: devHeaders(USER_A) });
    const listedEntry = (listed.json() as DateView[]).find((date) => date.id === created.id);
    expect(listedEntry?.status).toBe("COMPLETED");
  });

  it("lets either partner cancel directly from PLANNED", async () => {
    const created = await createOwnedDate(USER_A);
    const cancelled = await patchStatus(USER_B, created.id, "CANCELLED");
    expect(cancelled.statusCode).toBe(200);
    expect((cancelled.json() as DateView).status).toBe("CANCELLED");
  });

  it("round-trips an optional location on creation", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/dates",
      headers: devHeaders(USER_A),
      payload: {
        title: "Dinner at home",
        scheduledFor: "2027-08-08T18:30:00.000Z",
        location: "Our kitchen",
      },
    });
    expect(response.statusCode).toBe(201);
    const view = response.json() as DateView;
    expect(view.location).toBe("Our kitchen");

    // A location-less date stays null rather than inheriting anything.
    const bare = await app.inject({
      method: "POST",
      url: "/dates",
      headers: devHeaders(USER_A),
      payload: { title: "Long call", scheduledFor: "2027-09-09T21:00:00.000Z" },
    });
    expect((bare.json() as DateView).location).toBeNull();
  });
});

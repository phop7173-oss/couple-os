import { describe, expect, it } from "vitest";
import { coupleViewSchema, dateListSchema, dateViewSchema, healthResponseSchema, movieDateViewSchema } from "@couple-os/shared";
import {
  httpRoutes,
  createCoupleBodySchema,
  createDateBodySchema,
  createMovieDateBodySchema,
  setMovieDateReadinessBodySchema,
  updateDateStatusBodySchema,
} from "../src/http";
import {
  dateStartedPayloadSchema,
  pingPayloadSchema,
  pongPayloadSchema,
  readinessUpdatedPayloadSchema,
  roomJoinPayloadSchema,
  roomJoinResultSchema,
  roomPresenceUpdatedPayloadSchema,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from "../src/events";

// Type-level assertions: any of these keys not present on the declared
// event map interfaces would fail to compile, making client/server
// event drift a compile-time error rather than a silent runtime bug.
const clientToServerKeys: (keyof ClientToServerEvents)[] = ["ping", "room:join"];
const serverToClientKeys: (keyof ServerToClientEvents)[] = [
  "pong",
  "readiness:updated",
  "date:started",
  "room:presence",
];

describe("http route table", () => {
  it("declares the health route", () => {
    expect(httpRoutes.health.method).toBe("GET");
    expect(httpRoutes.health.path).toBe("/health");
  });

  it("parses a real health payload through the route response schema", () => {
    const payload = {
      app: "couple-os",
      version: "0.1.0",
      uptimeSeconds: 3,
      timestamp: new Date().toISOString(),
      database: "ok" as const,
    };
    expect(httpRoutes.health.response.safeParse(payload).success).toBe(true);
  });

  it("rejects an invalid health payload", () => {
    expect(httpRoutes.health.response.safeParse({ nonsense: true }).success).toBe(false);
  });

  it("health route response schema matches the shared schema", () => {
    expect(httpRoutes.health.response).toBe(healthResponseSchema);
  });

  it("declares the Movie Date readiness routes", () => {
    expect(httpRoutes.createMovieDate.path).toBe("/movie-dates");
    expect(httpRoutes.createMovieDate.method).toBe("POST");
    expect(httpRoutes.getMovieDate.path).toBe("/movie-dates/:id");
    expect(httpRoutes.setMovieDateReadiness.path).toBe("/movie-dates/:id/readiness");
    expect(httpRoutes.setMovieDateReadiness.method).toBe("PATCH");
    expect(httpRoutes.startMovieDate.path).toBe("/movie-dates/:id/start");
  });

  it("movie date route responses use the shared view schema", () => {
    for (const route of [
      httpRoutes.createMovieDate,
      httpRoutes.getMovieDate,
      httpRoutes.setMovieDateReadiness,
      httpRoutes.startMovieDate,
    ]) {
      expect(route.response).toBe(movieDateViewSchema);
    }
  });

  it("validates the create Movie Date body (name only)", () => {
    expect(createMovieDateBodySchema.safeParse({ name: "Movie Night" }).success).toBe(true);
    expect(createMovieDateBodySchema.safeParse({}).success).toBe(false);
    expect(createMovieDateBodySchema.safeParse({ name: "" }).success).toBe(false);
    expect(createMovieDateBodySchema.safeParse({ name: "x".repeat(121) }).success).toBe(false);
  });

  it("strips partner ids and couple ids from the create Movie Date body — membership resolves ownership", () => {
    const parsed = createMovieDateBodySchema.parse({
      name: "Movie Night",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
      coupleId: "couple-0002",
    });
    expect(parsed).toEqual({ name: "Movie Night" });
    expect("partnerAId" in parsed).toBe(false);
    expect("partnerBId" in parsed).toBe(false);
    expect("coupleId" in parsed).toBe(false);
  });

  it("validates the readiness body", () => {
    expect(setMovieDateReadinessBodySchema.safeParse({ ready: true }).success).toBe(true);
    expect(setMovieDateReadinessBodySchema.safeParse({ ready: "yes" }).success).toBe(false);
    expect(setMovieDateReadinessBodySchema.safeParse({}).success).toBe(false);
  });

  it("declares the couple routes", () => {
    expect(httpRoutes.createCouple.path).toBe("/couples");
    expect(httpRoutes.createCouple.method).toBe("POST");
    expect(httpRoutes.getMyCouple.path).toBe("/couple");
    expect(httpRoutes.getMyCouple.method).toBe("GET");
  });

  it("declares the membership lifecycle routes without client-supplied couple ids", () => {
    expect(httpRoutes.joinCouple.path).toBe("/couple/join");
    expect(httpRoutes.joinCouple.method).toBe("POST");
    expect("body" in httpRoutes.joinCouple).toBe(false);
    expect(httpRoutes.leaveCouple.path).toBe("/couple/leave");
    expect(httpRoutes.leaveCouple.method).toBe("POST");
    expect("body" in httpRoutes.leaveCouple).toBe(false);
  });

  it("couple route responses use the shared couple view schema", () => {
    expect(httpRoutes.createCouple.response).toBe(coupleViewSchema);
    expect(httpRoutes.getMyCouple.response).toBe(coupleViewSchema);
    expect(httpRoutes.joinCouple.response).toBe(coupleViewSchema);
  });

  it("validates the create couple body", () => {
    expect(
      createCoupleBodySchema.safeParse({ partnerAId: "user-alpha-01", partnerBId: "user-bravo-01" }).success,
    ).toBe(true);
    expect(createCoupleBodySchema.safeParse({ partnerAId: "user-alpha-01" }).success).toBe(false);
  });

  it("rejects a couple where both partners are the same user", () => {
    expect(
      createCoupleBodySchema.safeParse({ partnerAId: "user-alpha-01", partnerBId: "user-alpha-01" }).success,
    ).toBe(false);
  });
});

describe("shared date routes", () => {
  it("declares the date routes", () => {
    expect(httpRoutes.createDate.path).toBe("/dates");
    expect(httpRoutes.createDate.method).toBe("POST");
    expect(httpRoutes.listDates.path).toBe("/dates");
    expect(httpRoutes.listDates.method).toBe("GET");
    expect(httpRoutes.getDate.path).toBe("/dates/:id");
    expect(httpRoutes.getDate.method).toBe("GET");
    expect(httpRoutes.updateDateStatus.path).toBe("/dates/:id/status");
    expect(httpRoutes.updateDateStatus.method).toBe("PATCH");
  });

  it("date route responses use the shared date schemas", () => {
    expect(httpRoutes.createDate.response).toBe(dateViewSchema);
    expect(httpRoutes.listDates.response).toBe(dateListSchema);
    expect(httpRoutes.getDate.response).toBe(dateViewSchema);
    expect(httpRoutes.updateDateStatus.response).toBe(dateViewSchema);
  });

  it("strips any client-supplied couple id — membership resolves ownership", () => {
    expect(
      createDateBodySchema.safeParse({
        title: "Anniversary dinner",
        scheduledFor: "2026-12-31T19:30:00.000Z",
      }).success,
    ).toBe(true);
    const hostile = createDateBodySchema.parse({
      title: "Anniversary dinner",
      scheduledFor: "2026-12-31T19:30:00.000Z",
      coupleId: "couple-0002",
      status: "COMPLETED",
    });
    expect("coupleId" in hostile).toBe(false);
    expect("status" in hostile).toBe(false);
  });

  it("validates the create date body", () => {
    expect(createDateBodySchema.safeParse({ title: "", scheduledFor: "2026-12-31T19:30:00.000Z" }).success)
      .toBe(false);
    expect(createDateBodySchema.safeParse({ title: "Dinner", scheduledFor: "2026-12-31 19:30" }).success)
      .toBe(false);
    expect(createDateBodySchema.safeParse({ scheduledFor: "2026-12-31T19:30:00.000Z" }).success)
      .toBe(false);
    expect(
      createDateBodySchema.safeParse({
        title: "Dinner",
        scheduledFor: "2026-12-31T19:30:00.000Z",
        notes: "x".repeat(1001),
      }).success,
    ).toBe(false);
    expect(
      createDateBodySchema.safeParse({
        title: "Dinner",
        scheduledFor: "2026-12-31T19:30:00.000Z",
        notes: "Window seat",
      }).success,
    ).toBe(true);
  });

  it("validates the optional location on the create body", () => {
    const base = { title: "Dinner", scheduledFor: "2026-12-31T19:30:00.000Z" };
    expect(createDateBodySchema.safeParse(base).success).toBe(true);
    expect(createDateBodySchema.safeParse({ ...base, location: "Riverside park" }).success).toBe(true);
    expect(createDateBodySchema.safeParse({ ...base, location: "" }).success).toBe(false);
    expect(createDateBodySchema.safeParse({ ...base, location: "x".repeat(201) }).success).toBe(false);
  });

  it("validates the status transition body against the shared status model", () => {
    for (const status of ["PLANNED", "ACTIVE", "COMPLETED", "CANCELLED"]) {
      expect(updateDateStatusBodySchema.safeParse({ status }).success).toBe(true);
    }
    // Arbitrary client-supplied statuses never pass schema validation.
    expect(updateDateStatusBodySchema.safeParse({ status: "STARTED" }).success).toBe(false);
    expect(updateDateStatusBodySchema.safeParse({ status: "planned" }).success).toBe(false);
    expect(updateDateStatusBodySchema.safeParse({}).success).toBe(false);
    expect(updateDateStatusBodySchema.safeParse({ status: 42 }).success).toBe(false);
  });
});

describe("socket.io event contracts", () => {
  it("exposes the foundation and readiness events", () => {
    const allKeys = [...clientToServerKeys, ...serverToClientKeys];
    expect(allKeys).toEqual(
      expect.arrayContaining(["ping", "pong", "room:join", "readiness:updated", "date:started"]),
    );
  });

  it("validates ping payloads", () => {
    expect(pingPayloadSchema.safeParse({ clientTime: new Date().toISOString() }).success).toBe(true);
    expect(pingPayloadSchema.safeParse({ clientTime: "not-a-date" }).success).toBe(false);
  });

  it("validates pong payloads", () => {
    expect(pongPayloadSchema.safeParse({ serverTime: new Date().toISOString() }).success).toBe(true);
    expect(pongPayloadSchema.safeParse({ serverTime: 12345 }).success).toBe(false);
  });

  it("validates room join payloads", () => {
    expect(roomJoinPayloadSchema.safeParse({ roomKey: "movie-date-123" }).success).toBe(true);
    expect(roomJoinPayloadSchema.safeParse({ roomKey: "" }).success).toBe(false);
  });

  it("validates room join results", () => {
    expect(roomJoinResultSchema.safeParse({ status: "joined", roomKey: "movie-date-123" }).success).toBe(true);
    expect(roomJoinResultSchema.safeParse({ status: "rejected", roomKey: "movie-date-123" }).success).toBe(true);
    expect(roomJoinResultSchema.safeParse({ status: "maybe", roomKey: "movie-date-123" }).success).toBe(false);
  });

  it("carries the room presence in a successful join result", () => {
    const ok = roomJoinResultSchema.safeParse({
      status: "joined",
      roomKey: "movie-date-123",
      presence: { movieDateId: "movie-date-123", presentUserIds: ["user-alpha-01", "user-bravo-01"] },
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.presence).toEqual({
        movieDateId: "movie-date-123",
        presentUserIds: ["user-alpha-01", "user-bravo-01"],
      });
    }

    // A rejected join need not carry presence (the server never sends it).
    const rejected = roomJoinResultSchema.safeParse({ status: "rejected", roomKey: "movie-date-123" });
    expect(rejected.success).toBe(true);
    if (rejected.success) {
      expect(rejected.data.presence).toBeUndefined();
    }
  });

  it("validates room:presence payloads", () => {
    const ok = roomPresenceUpdatedPayloadSchema.safeParse({
      movieDateId: "movie-date-123",
      presentUserIds: ["user-alpha-01"],
    });
    expect(ok.success).toBe(true);
    expect(
      roomPresenceUpdatedPayloadSchema.safeParse({ movieDateId: "movie-date-123", presentUserIds: [""] }).success,
    ).toBe(false);
    expect(roomPresenceUpdatedPayloadSchema.safeParse({ movieDateId: "movie-date-123" }).success).toBe(false);
  });

  it("validates readiness:updated payloads", () => {
    const view = {
      id: "movie-date-0001",
      name: "Movie Night",
      partnerA: { id: "user-alpha-01", ready: true },
      partnerB: { id: "user-bravo-01", ready: false },
      status: "PENDING",
      canStart: false,
      createdAt: "2026-08-20T00:00:00.000Z",
      updatedAt: "2026-08-20T00:00:00.000Z",
    };
    expect(readinessUpdatedPayloadSchema.safeParse({ movieDateId: view.id, state: view }).success).toBe(true);
    expect(dateStartedPayloadSchema.safeParse({ movieDateId: view.id, state: { ...view, status: "STARTED" } }).success).toBe(true);
  });
});
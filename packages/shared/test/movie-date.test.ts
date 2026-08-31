import { describe, expect, it } from "vitest";
import {
  deriveCanStart,
  deriveStatus,
  movieDateStatusSchema,
  movieDateViewSchema,
  roomPresenceSchema,
  toMovieDateView,
  type MovieDateRecord,
} from "../src/movie-date";

describe("deriveStatus", () => {
  it("is PENDING while neither partner is ready", () => {
    expect(deriveStatus(false, false, "PENDING")).toBe("PENDING");
  });

  it("is PENDING while only one partner is ready", () => {
    expect(deriveStatus(true, false, "PENDING")).toBe("PENDING");
    expect(deriveStatus(false, true, "PENDING")).toBe("PENDING");
  });

  it("becomes READY only when both partners are ready", () => {
    expect(deriveStatus(true, true, "PENDING")).toBe("READY");
  });

  it("returns to PENDING when a partner revokes readiness", () => {
    expect(deriveStatus(false, true, "READY")).toBe("PENDING");
  });

  it("never downgrades a STARTED date", () => {
    expect(deriveStatus(true, true, "STARTED")).toBe("STARTED");
    expect(deriveStatus(false, false, "STARTED")).toBe("STARTED");
  });

  it("never downgrades a COMPLETED date", () => {
    expect(deriveStatus(true, true, "COMPLETED")).toBe("COMPLETED");
    expect(deriveStatus(false, false, "COMPLETED")).toBe("COMPLETED");
  });
});

describe("deriveCanStart", () => {
  it("allows start only when both partners are ready and the date is not started or completed", () => {
    expect(deriveCanStart(true, true, "PENDING")).toBe(true);
    expect(deriveCanStart(true, true, "READY")).toBe(true);
    expect(deriveCanStart(true, false, "READY")).toBe(false);
    expect(deriveCanStart(false, true, "READY")).toBe(false);
    expect(deriveCanStart(true, true, "STARTED")).toBe(false);
    expect(deriveCanStart(true, true, "COMPLETED")).toBe(false);
  });
});

describe("movieDateViewSchema", () => {
  const baseView = {
    id: "movie-date-0001",
    name: "Movie Night",
    partnerA: { id: "user-alpha-01", ready: false },
    partnerB: { id: "user-bravo-01", ready: false },
    status: "PENDING",
    canStart: false,
    createdAt: "2026-08-20T00:00:00.000Z",
    updatedAt: "2026-08-20T00:00:00.000Z",
  };

  it("accepts a valid view", () => {
    expect(movieDateViewSchema.safeParse(baseView).success).toBe(true);
  });

  it("accepts every status", () => {
    for (const status of ["PENDING", "READY", "STARTED", "COMPLETED"]) {
      expect(movieDateStatusSchema.safeParse(status).success).toBe(true);
    }
  });

  it("rejects an unknown status", () => {
    expect(movieDateStatusSchema.safeParse("WAITING").success).toBe(false);
  });

  it("rejects a missing partner", () => {
    const { partnerB: _partnerB, ...withoutPartnerB } = baseView;
    expect(movieDateViewSchema.safeParse(withoutPartnerB).success).toBe(false);
  });

  it("rejects a non-boolean readiness flag", () => {
    expect(
      movieDateViewSchema.safeParse({
        ...baseView,
        partnerA: { id: "user-alpha-01", ready: "yes" },
      }).success,
    ).toBe(false);
  });
});

describe("toMovieDateView", () => {
  const record: MovieDateRecord = {
    id: "movie-date-0001",
    name: "Movie Night",
    partnerAId: "user-alpha-01",
    partnerBId: "user-bravo-01",
    aReady: false,
    bReady: true,
    status: "PENDING",
    createdAt: "2026-08-20T00:00:00.000Z",
    updatedAt: "2026-08-20T00:00:00.000Z",
  };

  it("maps the record into the shared view shape", () => {
    expect(toMovieDateView(record)).toEqual({
      id: "movie-date-0001",
      name: "Movie Night",
      partnerA: { id: "user-alpha-01", ready: false },
      partnerB: { id: "user-bravo-01", ready: true },
      status: "PENDING",
      canStart: false,
      createdAt: "2026-08-20T00:00:00.000Z",
      updatedAt: "2026-08-20T00:00:00.000Z",
    });
  });

  it("derives READY and canStart when both partners are ready", () => {
    const view = toMovieDateView({ ...record, aReady: true, bReady: true });
    expect(view.status).toBe("READY");
    expect(view.canStart).toBe(true);
  });

  it("keeps STARTED terminal and disables start", () => {
    const view = toMovieDateView({ ...record, status: "STARTED", aReady: true, bReady: true });
    expect(view.status).toBe("STARTED");
    expect(view.canStart).toBe(false);
  });
});

describe("roomPresenceSchema", () => {
  it("accepts a valid presence payload", () => {
    expect(
      roomPresenceSchema.safeParse({
        movieDateId: "movie-date-0001",
        presentUserIds: ["user-alpha-01", "user-bravo-01"],
      }).success,
    ).toBe(true);
  });

  it("accepts an empty presence set", () => {
    expect(
      roomPresenceSchema.safeParse({ movieDateId: "movie-date-0001", presentUserIds: [] }).success,
    ).toBe(true);
  });

  it("rejects an invalid user id or a missing set", () => {
    expect(
      roomPresenceSchema.safeParse({ movieDateId: "movie-date-0001", presentUserIds: [""] }).success,
    ).toBe(false);
    expect(roomPresenceSchema.safeParse({ movieDateId: "movie-date-0001" }).success).toBe(false);
  });
});
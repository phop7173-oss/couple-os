import { describe, expect, it } from "vitest";
import {
  defaultPlaybackState,
  deriveCanStart,
  deriveStatus,
  mediaSourceSchema,
  movieDateStatusSchema,
  movieDateViewSchema,
  playbackStateSchema,
  roomPresenceSchema,
  toMovieDateView,
  type MovieDateRecord,
} from "../src/movie-date";

describe("deriveStatus", () => {
  it("is PENDING while neither partner is ready (media fixed)", () => {
    expect(deriveStatus(false, false, "PENDING", true)).toBe("PENDING");
  });

  it("is PENDING while only one partner is ready (media fixed)", () => {
    expect(deriveStatus(true, false, "PENDING", true)).toBe("PENDING");
    expect(deriveStatus(false, true, "PENDING", true)).toBe("PENDING");
  });

  it("becomes READY only when both partners are ready and media is fixed", () => {
    expect(deriveStatus(true, true, "PENDING", true)).toBe("READY");
  });

  it("never becomes READY when media is not fixed, even if both are ready", () => {
    expect(deriveStatus(true, true, "PENDING", false)).toBe("PENDING");
  });

  it("returns to PENDING when a partner revokes readiness", () => {
    expect(deriveStatus(false, true, "READY", true)).toBe("PENDING");
  });

  it("never downgrades a STARTED date", () => {
    expect(deriveStatus(true, true, "STARTED", true)).toBe("STARTED");
    expect(deriveStatus(false, false, "STARTED", true)).toBe("STARTED");
  });

  it("never downgrades a COMPLETED date", () => {
    expect(deriveStatus(true, true, "COMPLETED", true)).toBe("COMPLETED");
    expect(deriveStatus(false, false, "COMPLETED", true)).toBe("COMPLETED");
  });
});

describe("deriveCanStart", () => {
  it("allows start only when both partners are ready, media is fixed, and the date is not started or completed", () => {
    expect(deriveCanStart(true, true, "PENDING", true)).toBe(true);
    expect(deriveCanStart(true, true, "READY", true)).toBe(true);
    expect(deriveCanStart(true, false, "READY", true)).toBe(false);
    expect(deriveCanStart(false, true, "READY", true)).toBe(false);
    expect(deriveCanStart(true, true, "STARTED", true)).toBe(false);
    expect(deriveCanStart(true, true, "COMPLETED", true)).toBe(false);
  });

  it("never allows start without a fixed media source, even when both are ready", () => {
    expect(deriveCanStart(true, true, "PENDING", false)).toBe(false);
    expect(deriveCanStart(true, true, "READY", false)).toBe(false);
  });
});

describe("movieDateViewSchema", () => {
  const baseView = {
    id: "movie-date-0001",
    name: "Movie Night",
    partnerA: { id: "user-alpha-01", ready: false },
    partnerB: { id: "user-bravo-01", ready: false },
    mediaSource: null,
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
    coupleId: "couple-0001",
    aReady: false,
    bReady: true,
    mediaSource: null,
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
      mediaSource: null,
      status: "PENDING",
      canStart: false,
      createdAt: "2026-08-20T00:00:00.000Z",
      updatedAt: "2026-08-20T00:00:00.000Z",
    });
  });

  it("does not derive READY or canStart when both are ready but no media is fixed", () => {
    const view = toMovieDateView({ ...record, aReady: true, bReady: true });
    expect(view.status).toBe("PENDING");
    expect(view.canStart).toBe(false);
  });

  it("derives READY and canStart only when both partners are ready and media is fixed", () => {
    const view = toMovieDateView({
      ...record,
      aReady: true,
      bReady: true,
      mediaSource: {
        id: "fp-abc123",
        filename: "movie.mp4",
        mimeType: "video/mp4",
        duration: 5400,
        size: 100,
      },
    });
    expect(view.status).toBe("READY");
    expect(view.canStart).toBe(true);
  });

  it("keeps STARTED terminal and disables start", () => {
    const view = toMovieDateView({
      ...record,
      status: "STARTED",
      aReady: true,
      bReady: true,
      mediaSource: {
        id: "fp-abc123",
        filename: "movie.mp4",
        mimeType: "video/mp4",
        duration: 5400,
        size: 100,
      },
    });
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

describe("playbackStateSchema", () => {
  it("accepts a valid playing state", () => {
    expect(
      playbackStateSchema.safeParse({
        status: "playing",
        position: 125.4,
        revision: 3,
        updatedAt: "2026-08-20T00:00:00.000Z",
      }).success,
    ).toBe(true);
  });

  it("accepts a valid paused state at zero", () => {
    expect(
      playbackStateSchema.safeParse({
        status: "paused",
        position: 0,
        revision: 0,
        updatedAt: "2026-08-20T00:00:00.000Z",
      }).success,
    ).toBe(true);
  });

  it("rejects an unknown status", () => {
    expect(
      playbackStateSchema.safeParse({
        status: "buffering",
        position: 0,
        revision: 0,
        updatedAt: "2026-08-20T00:00:00.000Z",
      }).success,
    ).toBe(false);
  });

  it("rejects a negative position or revision", () => {
    expect(
      playbackStateSchema.safeParse({
        status: "playing",
        position: -1,
        revision: 0,
        updatedAt: "2026-08-20T00:00:00.000Z",
      }).success,
    ).toBe(false);
    expect(
      playbackStateSchema.safeParse({
        status: "playing",
        position: 0,
        revision: -1,
        updatedAt: "2026-08-20T00:00:00.000Z",
      }).success,
    ).toBe(false);
  });

  it("rejects a non-integer revision", () => {
    expect(
      playbackStateSchema.safeParse({
        status: "playing",
        position: 0,
        revision: 1.5,
        updatedAt: "2026-08-20T00:00:00.000Z",
      }).success,
    ).toBe(false);
  });
});

describe("defaultPlaybackState", () => {
  it("is initially paused at zero with revision zero", () => {
    const state = defaultPlaybackState();
    expect(state.status).toBe("paused");
    expect(state.position).toBe(0);
    expect(state.revision).toBe(0);
    // Parses as a valid playback state per the shared contract.
    expect(playbackStateSchema.safeParse(state).success).toBe(true);
  });
});

describe("mediaSourceSchema", () => {
  const valid = {
    id: "fp-abc123",
    filename: "movie.mp4",
    mimeType: "video/mp4",
    duration: 5400,
    size: 1_234_567_890,
  };

  it("accepts complete safe metadata", () => {
    expect(mediaSourceSchema.safeParse(valid).success).toBe(true);
  });

  it("accepts a nullish duration", () => {
    expect(mediaSourceSchema.safeParse({ ...valid, duration: null }).success).toBe(true);
    expect(mediaSourceSchema.safeParse({ ...valid, duration: undefined }).success).toBe(true);
  });

  it("rejects a missing id or filename", () => {
    expect(mediaSourceSchema.safeParse({ ...valid, id: "" }).success).toBe(false);
    expect(mediaSourceSchema.safeParse({ ...valid, filename: "" }).success).toBe(false);
  });

  it("rejects a negative size or duration", () => {
    expect(mediaSourceSchema.safeParse({ ...valid, size: -1 }).success).toBe(false);
    expect(mediaSourceSchema.safeParse({ ...valid, duration: -1 }).success).toBe(false);
  });

  it("is included in the movie date view when present", () => {
    const view = toMovieDateView({
      id: "movie-date-0001",
      name: "Movie Night",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
      coupleId: "couple-0001",
      aReady: false,
      bReady: false,
      mediaSource: valid,
      status: "PENDING",
      createdAt: "2026-08-20T00:00:00.000Z",
      updatedAt: "2026-08-20T00:00:00.000Z",
    });
    expect(view.mediaSource).toEqual(valid);
    expect(movieDateViewSchema.safeParse(view).success).toBe(true);
  });
});
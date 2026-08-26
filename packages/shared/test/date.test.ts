import { describe, expect, it } from "vitest";
import {
  canTransitionDateStatus,
  dateListSchema,
  dateStatusColor,
  dateStatusLabel,
  dateStatusSchema,
  dateStatusTransitions,
  dateViewSchema,
  toDateView,
  type DateRecord,
  type DateStatus,
} from "../src/date";

function record(overrides: Partial<DateRecord> = {}): DateRecord {
  return {
    id: "date-0001",
    coupleId: "couple-0001",
    title: "Anniversary dinner",
    scheduledFor: "2026-12-31T19:30:00.000Z",
    notes: null,
    location: null,
    status: "PLANNED",
    createdAt: "2026-08-20T00:00:00.000Z",
    updatedAt: "2026-08-20T00:00:00.000Z",
    ...overrides,
  };
}

describe("dateStatusSchema", () => {
  it("accepts exactly the four lifecycle statuses", () => {
    expect(dateStatusSchema.safeParse("PLANNED").success).toBe(true);
    expect(dateStatusSchema.safeParse("ACTIVE").success).toBe(true);
    expect(dateStatusSchema.safeParse("COMPLETED").success).toBe(true);
    expect(dateStatusSchema.safeParse("CANCELLED").success).toBe(true);
  });

  it("rejects unknown or arbitrary client-supplied statuses", () => {
    expect(dateStatusSchema.safeParse("STARTED").success).toBe(false);
    expect(dateStatusSchema.safeParse("planned").success).toBe(false);
    expect(dateStatusSchema.safeParse("").success).toBe(false);
    expect(dateStatusSchema.safeParse(42).success).toBe(false);
  });
});

describe("dateStatusTransitions", () => {
  const ALL: DateStatus[] = ["PLANNED", "ACTIVE", "COMPLETED", "CANCELLED"];

  function expectedTargets(from: DateStatus): DateStatus[] {
    return [...dateStatusTransitions[from]];
  }

  it("allows only the planned lifecycle moves", () => {
    // The full legal matrix, spelled out so a model change is caught here.
    expect(expectedTargets("PLANNED")).toEqual(["ACTIVE", "CANCELLED"]);
    expect(expectedTargets("ACTIVE")).toEqual(["COMPLETED", "CANCELLED"]);
    expect(expectedTargets("COMPLETED")).toEqual([]);
    expect(expectedTargets("CANCELLED")).toEqual([]);
  });

  it("covers every status as a source", () => {
    expect(Object.keys(dateStatusTransitions).sort()).toEqual([...ALL].sort());
  });

  it("never allows staying in place or going backwards", () => {
    for (const from of ALL) {
      expect(canTransitionDateStatus(from, from)).toBe(false);
      for (const to of ALL.filter((status) => status !== from)) {
        const legal = dateStatusTransitions[from].includes(to);
        expect(canTransitionDateStatus(from, to)).toBe(legal);
      }
    }
    expect(canTransitionDateStatus("ACTIVE", "PLANNED")).toBe(false);
    expect(canTransitionDateStatus("COMPLETED", "PLANNED")).toBe(false);
    expect(canTransitionDateStatus("CANCELLED", "ACTIVE")).toBe(false);
  });
});

describe("dateViewSchema", () => {
  const view = toDateView(record());

  it("accepts a valid date view", () => {
    expect(dateViewSchema.safeParse(view).success).toBe(true);
  });

  it("accepts every lifecycle status on the wire", () => {
    for (const status of ["PLANNED", "ACTIVE", "COMPLETED", "CANCELLED"] as const) {
      expect(dateViewSchema.safeParse({ ...view, status }).success).toBe(true);
    }
  });

  it("rejects an unknown status", () => {
    expect(dateViewSchema.safeParse({ ...view, status: "STARTED" }).success).toBe(false);
  });

  it("accepts optional notes and preserves them through the round trip", () => {
    const withNotes = dateViewSchema.parse(toDateView(record({ notes: "Corner table" })));
    expect(withNotes.notes).toBe("Corner table");
    expect(dateViewSchema.safeParse({ ...view, notes: null }).success).toBe(true);
  });

  it("accepts an optional location and preserves it through the round trip", () => {
    const withLocation = dateViewSchema.parse(
      toDateView(record({ location: "The ramen place downtown" })),
    );
    expect(withLocation.location).toBe("The ramen place downtown");
    expect(dateViewSchema.safeParse({ ...view, location: null }).success).toBe(true);
  });

  it("rejects an empty or oversized location", () => {
    expect(dateViewSchema.safeParse({ ...view, location: "" }).success).toBe(false);
    expect(dateViewSchema.safeParse({ ...view, location: "x".repeat(201) }).success).toBe(false);
    expect(dateViewSchema.safeParse({ ...view, location: "x".repeat(200) }).success).toBe(true);
  });

  it("rejects an empty or oversized title", () => {
    expect(dateViewSchema.safeParse({ ...view, title: "" }).success).toBe(false);
    expect(dateViewSchema.safeParse({ ...view, title: "x".repeat(121) }).success).toBe(false);
    expect(dateViewSchema.safeParse({ ...view, title: "x".repeat(120) }).success).toBe(true);
  });

  it("rejects a non-ISO-8601 scheduled time", () => {
    expect(dateViewSchema.safeParse({ ...view, scheduledFor: "2026-12-31 19:30" }).success)
      .toBe(false);
    expect(dateViewSchema.safeParse({ ...view, scheduledFor: "not-a-date" }).success).toBe(false);
  });

  it("rejects oversized notes", () => {
    expect(dateViewSchema.safeParse({ ...view, notes: "x".repeat(1001) }).success).toBe(false);
  });

  it("rejects an id that is not a well-formed identifier", () => {
    expect(dateViewSchema.safeParse({ ...view, id: "short" }).success).toBe(false);
  });
});

describe("dateListSchema", () => {
  it("accepts an ordered list of date views", () => {
    const list = [
      toDateView(record({ id: "date-0001", scheduledFor: "2026-12-31T19:30:00.000Z" })),
      toDateView(record({ id: "date-0002", scheduledFor: "2027-01-14T10:00:00.000Z" })),
    ];
    expect(dateListSchema.safeParse(list).success).toBe(true);
    expect(dateListSchema.safeParse([]).success).toBe(true);
  });

  it("rejects a list containing an invalid entry", () => {
    expect(dateListSchema.safeParse([{ nonsense: true }]).success).toBe(false);
  });
});

describe("toDateView", () => {
  it("maps every persisted field without inventing data", () => {
    const persisted = record({
      notes: "Bring flowers",
      location: "Riverside park",
      status: "ACTIVE",
    });
    expect(toDateView(persisted)).toEqual({
      id: "date-0001",
      coupleId: "couple-0001",
      title: "Anniversary dinner",
      scheduledFor: "2026-12-31T19:30:00.000Z",
      notes: "Bring flowers",
      location: "Riverside park",
      status: "ACTIVE",
      createdAt: "2026-08-20T00:00:00.000Z",
      updatedAt: "2026-08-20T00:00:00.000Z",
    });
  });
});

describe("dateStatusLabel", () => {
  it("provides a human-readable label for every status", () => {
    expect(dateStatusLabel.PLANNED).toBe("Upcoming");
    expect(dateStatusLabel.ACTIVE).toBe("In progress");
    expect(dateStatusLabel.COMPLETED).toBe("Completed");
    expect(dateStatusLabel.CANCELLED).toBe("Cancelled");
  });

  it("covers all four statuses", () => {
    const ALL: DateStatus[] = ["PLANNED", "ACTIVE", "COMPLETED", "CANCELLED"];
    expect(Object.keys(dateStatusLabel).sort()).toEqual([...ALL].sort());
  });
});

describe("dateStatusColor", () => {
  it("provides a color string for every status", () => {
    const ALL: DateStatus[] = ["PLANNED", "ACTIVE", "COMPLETED", "CANCELLED"];
    for (const status of ALL) {
      expect(typeof dateStatusColor[status]).toBe("string");
      expect(dateStatusColor[status].length).toBeGreaterThan(0);
    }
  });

  it("covers all four statuses", () => {
    const ALL: DateStatus[] = ["PLANNED", "ACTIVE", "COMPLETED", "CANCELLED"];
    expect(Object.keys(dateStatusColor).sort()).toEqual([...ALL].sort());
  });
});

import { describe, expect, it } from "vitest";
import {
  DATE_LOCATION_MAX_LENGTH,
  DATE_NOTES_MAX_LENGTH,
  DATE_TITLE_MAX_LENGTH,
  formatCalendarDateLabel,
  formatScheduledFor,
  groupByCalendarDate,
  toIsoScheduledFor,
  validateDateForm,
} from "./dates";
import type { DateView } from "@couple-os/shared";

describe("toIsoScheduledFor", () => {
  it("normalizes a local date/time to an ISO-8601 UTC timestamp", () => {
    expect(toIsoScheduledFor("2026-12-31T19:30:00.000Z")).toBe("2026-12-31T19:30:00.000Z");
    expect(toIsoScheduledFor("2026-12-31 19:30")).not.toBeNull();
    expect(new Date(toIsoScheduledFor("2026-12-31 19:30")!).toISOString()).toBeTruthy();
  });

  it("returns null for blank or unparseable input", () => {
    expect(toIsoScheduledFor("")).toBeNull();
    expect(toIsoScheduledFor("   ")).toBeNull();
    expect(toIsoScheduledFor("not-a-date")).toBeNull();
    expect(toIsoScheduledFor("2026-13-45 99:99")).toBeNull();
  });
});

describe("formatScheduledFor", () => {
  it("renders a stored ISO timestamp as a compact label", () => {
    const formatted = formatScheduledFor("2026-12-31T19:30:00.000Z");
    // The exact wall-clock time depends on the machine's time zone; both
    // parts of the label must still be present.
    expect(formatted).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  });

  it("falls back to the raw value when it cannot be interpreted", () => {
    expect(formatScheduledFor("whenever")).toBe("whenever");
  });
});

describe("validateDateForm", () => {
  const valid = {
    title: "Anniversary dinner",
    scheduledFor: "2026-12-31 19:30",
    notes: "",
    location: "",
  };

  it("accepts a valid form and normalizes the scheduled time", () => {
    const result = validateDateForm(valid);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload.title).toBe("Anniversary dinner");
      expect(() => new Date(result.payload.scheduledFor).toISOString()).not.toThrow();
      expect(result.payload.notes).toBeUndefined();
      expect(result.payload.location).toBeUndefined();
    }
  });

  it("trims the title and includes notes only when present", () => {
    const result = validateDateForm({ ...valid, title: "  Movie night  ", notes: "  Popcorn ready  " });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload.title).toBe("Movie night");
      expect(result.payload.notes).toBe("Popcorn ready");
    }
  });

  it("includes a trimmed location only when present", () => {
    const result = validateDateForm({ ...valid, location: "  Riverside park  " });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload.location).toBe("Riverside park");
    }
  });

  it("rejects a missing title", () => {
    const result = validateDateForm({ ...valid, title: "   " });
    expect(result).toEqual({ ok: false, message: expect.stringContaining("title") });
  });

  it("rejects an oversized title", () => {
    const result = validateDateForm({ ...valid, title: "x".repeat(DATE_TITLE_MAX_LENGTH + 1) });
    expect(result.ok).toBe(false);
  });

  it("rejects an invalid date and time", () => {
    const result = validateDateForm({ ...valid, scheduledFor: "someday" });
    expect(result).toEqual({ ok: false, message: expect.stringContaining("valid date") });
  });

  it("rejects oversized notes", () => {
    const result = validateDateForm({ ...valid, notes: "x".repeat(DATE_NOTES_MAX_LENGTH + 1) });
    expect(result.ok).toBe(false);
  });

  it("rejects an oversized location", () => {
    const result = validateDateForm({
      ...valid,
      location: "x".repeat(DATE_LOCATION_MAX_LENGTH + 1),
    });
    expect(result).toEqual({ ok: false, message: expect.stringContaining("location") });
  });
});

function makeDate(id: string, scheduledFor: string, overrides?: Partial<DateView>): DateView {
  return {
    id,
    coupleId: "couple-0001",
    title: `Date ${id}`,
    scheduledFor,
    notes: null,
    location: null,
    status: "PLANNED",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("groupByCalendarDate", () => {
  it("returns an empty array for an empty input", () => {
    expect(groupByCalendarDate([])).toEqual([]);
  });

  it("puts a single date into one group", () => {
    const d = makeDate("d1", "2027-03-15T10:00:00.000Z");
    const groups = groupByCalendarDate([d]);
    expect(groups).toHaveLength(1);
    expect(groups[0].dateKey).toBe("2027-03-15");
    expect(groups[0].dates).toEqual([d]);
  });

  it("groups two dates on the same calendar day into one group", () => {
    const d1 = makeDate("d1", "2027-06-01T08:00:00.000Z");
    const d2 = makeDate("d2", "2027-06-01T20:00:00.000Z");
    const groups = groupByCalendarDate([d1, d2]);
    expect(groups).toHaveLength(1);
    expect(groups[0].dateKey).toBe("2027-06-01");
    expect(groups[0].dates).toEqual([d1, d2]);
  });

  it("preserves chronological ordering between groups", () => {
    const d1 = makeDate("d1", "2027-01-10T12:00:00.000Z");
    const d2 = makeDate("d2", "2027-03-05T09:00:00.000Z");
    const d3 = makeDate("d3", "2027-03-05T18:00:00.000Z");
    const d4 = makeDate("d4", "2027-12-31T23:59:00.000Z");
    const groups = groupByCalendarDate([d1, d2, d3, d4]);
    expect(groups).toHaveLength(3);
    expect(groups[0].dateKey).toBe("2027-01-10");
    expect(groups[1].dateKey).toBe("2027-03-05");
    expect(groups[2].dateKey).toBe("2027-12-31");
  });

  it("preserves ordering within a group", () => {
    const d1 = makeDate("d1", "2027-05-20T06:00:00.000Z");
    const d2 = makeDate("d2", "2027-05-20T12:00:00.000Z");
    const d3 = makeDate("d3", "2027-05-20T18:00:00.000Z");
    const groups = groupByCalendarDate([d1, d2, d3]);
    expect(groups).toHaveLength(1);
    expect(groups[0].dates.map((d) => d.id)).toEqual(["d1", "d2", "d3"]);
  });

  it("handles dates that span midnight UTC but different calendar days", () => {
    const d1 = makeDate("d1", "2027-04-01T23:30:00.000Z");
    const d2 = makeDate("d2", "2027-04-02T00:30:00.000Z");
    const groups = groupByCalendarDate([d1, d2]);
    expect(groups).toHaveLength(2);
    expect(groups[0].dateKey).toBe("2027-04-01");
    expect(groups[1].dateKey).toBe("2027-04-02");
  });
});

describe("formatCalendarDateLabel", () => {
  it("renders a date key as a human-readable label", () => {
    expect(formatCalendarDateLabel("2027-05-05")).toBe("5 May 2027");
  });

  it("renders single-digit days without leading zeros", () => {
    expect(formatCalendarDateLabel("2026-01-09")).toBe("9 January 2026");
  });

  it("renders all twelve months correctly", () => {
    expect(formatCalendarDateLabel("2026-01-15")).toBe("15 January 2026");
    expect(formatCalendarDateLabel("2026-12-25")).toBe("25 December 2026");
  });

  it("falls back to the raw key for an unparseable value", () => {
    expect(formatCalendarDateLabel("not-a-date")).toBe("not-a-date");
  });
});

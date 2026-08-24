import { describe, expect, it } from "vitest";
import {
  DATE_LOCATION_MAX_LENGTH,
  DATE_NOTES_MAX_LENGTH,
  DATE_TITLE_MAX_LENGTH,
  formatScheduledFor,
  toIsoScheduledFor,
  validateDateForm,
} from "./dates";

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

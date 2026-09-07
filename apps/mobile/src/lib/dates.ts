import type { CreateDateBody } from "@couple-os/contracts";
import type { DateView } from "@couple-os/shared";

/**
 * Pure validation/normalization for the date creation form.
 *
 * The server contract remains the single source of truth (`createDateBodySchema`);
 * these helpers only give the form fast, honest local feedback and normalize
 * the scheduled time to the ISO-8601 UTC shape the contract requires. Every
 * request is still validated by the server.
 */
export const DATE_TITLE_MAX_LENGTH = 120;
export const DATE_NOTES_MAX_LENGTH = 1000;
export const DATE_LOCATION_MAX_LENGTH = 200;

export interface DateFormInput {
  title: string;
  scheduledFor: string;
  notes: string;
  location: string;
}

export type DateFormResult =
  | { ok: true; payload: CreateDateBody }
  | { ok: false; message: string };

/**
 * Normalizes a user-entered date/time to an ISO-8601 UTC timestamp, or
 * returns null when it cannot be interpreted as a real moment in time.
 */
export function toIsoScheduledFor(input: string): string | null {
  const trimmed = input.trim();
  if (trimmed === "") {
    return null;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed.toISOString();
}

/**
 * Renders a stored ISO timestamp as a compact local date/time label, e.g.
 * "31 December 2026 · 19:30". Falls back to the raw value when it cannot be
 * interpreted. Preserves the stored wall-clock time for the device's zone.
 */
export function formatScheduledFor(scheduledFor: string): string {
  const parsed = new Date(scheduledFor);
  if (Number.isNaN(parsed.getTime())) {
    return scheduledFor;
  }
  const pad = (value: number): string => String(value).padStart(2, "0");
  return (
    `${parsed.getDate()} ${monthName(parsed.getMonth() + 1)} ${parsed.getFullYear()} · ` +
    `${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`
  );
}

export function validateDateForm(input: DateFormInput): DateFormResult {
  const title = input.title.trim();
  if (title === "") {
    return { ok: false, message: "Give the date a title." };
  }
  if (title.length > DATE_TITLE_MAX_LENGTH) {
    return { ok: false, message: `Keep the title under ${DATE_TITLE_MAX_LENGTH} characters.` };
  }
  const scheduledFor = toIsoScheduledFor(input.scheduledFor);
  if (scheduledFor === null) {
    return {
      ok: false,
      message: 'Enter a valid date and time, e.g. 2026-12-31 19:30.',
    };
  }
  const notes = input.notes.trim();
  if (notes.length > DATE_NOTES_MAX_LENGTH) {
    return { ok: false, message: `Keep notes under ${DATE_NOTES_MAX_LENGTH} characters.` };
  }
  const location = input.location.trim();
  if (location.length > DATE_LOCATION_MAX_LENGTH) {
    return {
      ok: false,
      message: `Keep the location under ${DATE_LOCATION_MAX_LENGTH} characters.`,
    };
  }
  return {
    ok: true,
    payload: {
      title,
      scheduledFor,
      ...(notes === "" ? {} : { notes }),
      ...(location === "" ? {} : { location }),
    },
  };
}

export type DateTimeField = "year" | "month" | "day" | "hour" | "minute";

/**
 * Structured date/time entry. Each value is the raw (possibly empty) text a
 * user typed into a dedicated numeric field, so the form never looks like
 * hand-typing a raw timestamp.
 */
export interface DateTimeParts {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
}

export type DateTimeValidation =
  | { ok: true; iso: string; preview: string }
  | { ok: false; field: DateTimeField; message: string };

const DAYS_IN_MONTH = (year: number, month: number): number =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * Validates a structured date/time entry into a real, possible moment.
 * Rejects impossible dates (e.g. month 13, day 0, 31 February, 99:99) and
 * returns a field-specific, actionable message plus a friendly preview.
 * The resulting ISO timestamp is built in UTC so validation is
 * timezone-independent and deterministic.
 */
export function validateDateTimeParts(parts: DateTimeParts): DateTimeValidation {
  const { year, month, day, hour, minute } = parts;
  const y = Number(year.trim());
  const m = Number(month.trim());
  const d = Number(day.trim());
  const h = Number(hour.trim());
  const min = Number(minute.trim());

  if (year.trim() === "" || !Number.isFinite(y)) {
    return { ok: false, field: "year", message: "Enter the year, e.g. 2027." };
  }
  if (y < 1970 || y > 2100) {
    return { ok: false, field: "year", message: "Choose a year between 1970 and 2100." };
  }
  if (month.trim() === "" || !Number.isFinite(m)) {
    return { ok: false, field: "month", message: "Enter the month as a number, e.g. 5 for May." };
  }
  if (m < 1 || m > 12) {
    return { ok: false, field: "month", message: "Months run from 1 (January) to 12 (December)." };
  }
  if (day.trim() === "" || !Number.isFinite(d)) {
    return { ok: false, field: "day", message: "Enter the day of the month, e.g. 15." };
  }
  if (d < 1 || d > DAYS_IN_MONTH(y, m)) {
    return {
      ok: false,
      field: "day",
      message: `${monthName(m)} ${y} has ${DAYS_IN_MONTH(y, m)} days.`,
    };
  }
  if (hour.trim() === "" || !Number.isFinite(h) || h < 0 || h > 23) {
    return { ok: false, field: "hour", message: "Hours run from 0 to 23." };
  }
  if (minute.trim() === "" || !Number.isFinite(min) || min < 0 || min > 59) {
    return { ok: false, field: "minute", message: "Minutes run from 0 to 59." };
  }

  const iso = new Date(Date.UTC(y, m - 1, d, h, min)).toISOString();
  return { ok: true, iso, preview: formatDateTimePreview(y, m, d, h, min) };
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function monthName(month: number): string {
  return MONTH_NAMES[month - 1] ?? String(month);
}

/** A friendly, unambiguous preview like "5 May 2027 · 19:30". */
function formatDateTimePreview(year: number, month: number, day: number, hour: number, minute: number): string {
  return `${day} ${monthName(month)} ${year} · ${pad2(hour)}:${pad2(minute)}`;
}

/**
 * Pre-fills an empty structured date/time form from an existing ISO
 * timestamp (the year/month/day/hour/minute in UTC), so editing an existing
 * date shows meaningful values rather than blank boxes.
 */
export function dateTimePartsFromIso(iso: string): DateTimeParts {
  return {
    year: iso.slice(0, 4),
    month: iso.slice(5, 7),
    day: iso.slice(8, 10),
    hour: iso.slice(11, 13),
    minute: iso.slice(14, 16),
  };
}

/**
 * A group of dates sharing the same calendar day, ordered chronologically
 * within the group. The `dateKey` is a plain `YYYY-MM-DD` string used as
 * the grouping identity and as a stable React key.
 */
export interface DateGroup {
  dateKey: string;
  dates: DateView[];
}

/**
 * Groups an already-chronologically-sorted list of dates by their calendar
 * day (year-month-day in UTC). The input array must be sorted ascending by
 * `scheduledFor`; the output preserves that ordering both between groups
 * and within each group.
 */
export function groupByCalendarDate(dates: readonly DateView[]): DateGroup[] {
  const groups: DateGroup[] = [];
  let current: DateGroup | null = null;

  for (const date of dates) {
    const key = calendarDateKey(date.scheduledFor);
    if (current !== null && current.dateKey === key) {
      current.dates.push(date);
    } else {
      current = { dateKey: key, dates: [date] };
      groups.push(current);
    }
  }

  return groups;
}

/**
 * Extracts a `YYYY-MM-DD` key from an ISO-8601 timestamp using UTC
 * components so grouping is timezone-independent.
 */
function calendarDateKey(iso: string): string {
  const d = new Date(iso);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Renders a calendar date key (`YYYY-MM-DD`) as a human-readable label
 * like "5 May 2027". Falls back to the raw key when parsing fails.
 */
export function formatCalendarDateLabel(dateKey: string): string {
  const d = new Date(dateKey + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) {
    return dateKey;
  }
  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

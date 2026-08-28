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
 * Renders a stored ISO timestamp as a compact local date/time label.
 * Falls back to the raw value when it cannot be interpreted.
 */
export function formatScheduledFor(scheduledFor: string): string {
  const parsed = new Date(scheduledFor);
  if (Number.isNaN(parsed.getTime())) {
    return scheduledFor;
  }
  const pad = (value: number): string => String(value).padStart(2, "0");
  return (
    `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())} ` +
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

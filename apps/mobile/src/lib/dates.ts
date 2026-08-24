import type { CreateDateBody } from "@couple-os/contracts";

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

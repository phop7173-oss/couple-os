import { z } from "zod";
import { idSchema } from "./ids";
import { isoTimestampSchema } from "./time";

/**
 * The lifecycle of a shared date (COUPLE-018 — Date Status & Planning):
 * a date is PLANNED until the couple starts it, then ACTIVE, and ends as
 * either COMPLETED or CANCELLED. The server owns every transition; clients
 * can never assert an arbitrary status.
 */
export const dateStatusSchema = z.enum(["PLANNED", "ACTIVE", "COMPLETED", "CANCELLED"]);

export type DateStatus = z.infer<typeof dateStatusSchema>;

/**
 * The explicit server-side status model. Kept as data so future product
 * features extend it without changing callers: a transition is legal only
 * when the target appears in the current status's list. COMPLETED and
 * CANCELLED are terminal by design.
 */
export const dateStatusTransitions: Readonly<Record<DateStatus, readonly DateStatus[]>> = {
  PLANNED: ["ACTIVE", "CANCELLED"],
  ACTIVE: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

/** Whether one date status may legally follow another. Server-side only. */
export function canTransitionDateStatus(from: DateStatus, to: DateStatus): boolean {
  return dateStatusTransitions[from].includes(to);
}

/**
 * The persisted shape of a shared date as stored by the repository layer.
 * A date always belongs to a couple; the couple is resolved server-side from
 * membership and is never accepted from the client.
 */
export interface DateRecord {
  id: string;
  coupleId: string;
  title: string;
  /** ISO-8601 timestamp of when the date is planned for. */
  scheduledFor: string;
  notes: string | null;
  /** Where the date happens, when it has one (dinner, trip, walk…). */
  location: string | null;
  status: DateStatus;
  createdAt: string;
  updatedAt: string;
}

/**
 * The authoritative view of a shared date exchanged over HTTP. Both partners
 * of the owning couple receive the same shape.
 */
export const dateViewSchema = z.object({
  id: idSchema,
  coupleId: idSchema,
  title: z.string().min(1).max(120),
  scheduledFor: isoTimestampSchema,
  notes: z.string().max(1000).nullable(),
  location: z.string().min(1).max(200).nullable(),
  status: dateStatusSchema,
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
});

export type DateView = z.infer<typeof dateViewSchema>;

/** All dates of one couple, ordered by their scheduled time. */
export const dateListSchema = z.array(dateViewSchema);

export type DateList = z.infer<typeof dateListSchema>;

export function toDateView(record: DateRecord): DateView {
  return {
    id: record.id,
    coupleId: record.coupleId,
    title: record.title,
    scheduledFor: record.scheduledFor,
    notes: record.notes,
    location: record.location,
    status: record.status,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

/**
 * Human-readable display labels for date statuses. The raw enum values
 * ("PLANNED", "ACTIVE", …) are wire identifiers; these labels are what
 * the user actually sees in the UI.
 */
export const dateStatusLabel: Readonly<Record<DateStatus, string>> = {
  PLANNED: "Upcoming",
  ACTIVE: "In progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

/**
 * Semantic color tokens for each date status. The values are CSS color
 * strings that the mobile app can use directly via StyleSheet. Kept in
 * the shared package so both list and detail views stay consistent.
 */
export const dateStatusColor: Readonly<Record<DateStatus, string>> = {
  PLANNED: "#C9A6FF",
  ACTIVE: "#7BD88F",
  COMPLETED: "#9A91B2",
  CANCELLED: "#E56B6F",
};

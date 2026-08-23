import { z } from "zod";
import { idSchema } from "./ids";
import { isoTimestampSchema } from "./time";

/**
 * The status foundation for shared dates. COUPLE-016 only establishes the
 * persisted lifecycle anchor ("PLANNED"); future tasks extend this enum with
 * real transitions instead of inventing state now.
 */
export const dateStatusSchema = z.enum(["PLANNED"]);

export type DateStatus = z.infer<typeof dateStatusSchema>;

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
    status: record.status,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

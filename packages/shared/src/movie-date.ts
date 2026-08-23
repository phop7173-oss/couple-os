import { z } from "zod";
import { idSchema } from "./ids";
import { isoTimestampSchema } from "./time";

export const movieDateStatusSchema = z.enum(["PENDING", "READY", "STARTED", "COMPLETED"]);

export type MovieDateStatus = z.infer<typeof movieDateStatusSchema>;

/**
 * The persisted shape of a Movie Date as stored by the repository layer.
 * The server is the single source of truth; this record is never computed
 * client-side.
 */
export interface MovieDateRecord {
  id: string;
  name: string;
  partnerAId: string;
  partnerBId: string;
  aReady: boolean;
  bReady: boolean;
  status: MovieDateStatus;
  createdAt: string;
  updatedAt: string;
}

export const movieDatePartnerSchema = z.object({
  id: idSchema,
  ready: z.boolean(),
});

export type MovieDatePartner = z.infer<typeof movieDatePartnerSchema>;

/**
 * The authoritative view of a Movie Date shared with both clients over HTTP
 * and realtime events.
 */
export const movieDateViewSchema = z.object({
  id: idSchema,
  name: z.string().min(1).max(120),
  partnerA: movieDatePartnerSchema,
  partnerB: movieDatePartnerSchema,
  status: movieDateStatusSchema,
  canStart: z.boolean(),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
});

export type MovieDateView = z.infer<typeof movieDateViewSchema>;

/**
 * Derives the shared status from the two readiness flags and the current
 * status. Once a date is STARTED or COMPLETED those states are terminal and
 * are never downgraded by readiness changes.
 */
export function deriveStatus(
  aReady: boolean,
  bReady: boolean,
  current: MovieDateStatus,
): MovieDateStatus {
  if (current === "STARTED" || current === "COMPLETED") {
    return current;
  }
  return aReady && bReady ? "READY" : "PENDING";
}

/**
 * The movie may start only when both partners are ready and the date has
 * not already been started or completed. UI gating and server-side start
 * enforcement both use this single rule.
 */
export function deriveCanStart(
  aReady: boolean,
  bReady: boolean,
  status: MovieDateStatus,
): boolean {
  return aReady && bReady && status !== "STARTED" && status !== "COMPLETED";
}

export function toMovieDateView(record: MovieDateRecord): MovieDateView {
  return {
    id: record.id,
    name: record.name,
    partnerA: { id: record.partnerAId, ready: record.aReady },
    partnerB: { id: record.partnerBId, ready: record.bReady },
    status: deriveStatus(record.aReady, record.bReady, record.status),
    canStart: deriveCanStart(record.aReady, record.bReady, record.status),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}
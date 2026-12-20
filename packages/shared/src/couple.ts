import { z } from "zod";
import { idSchema } from "./ids";
import { isoTimestampSchema } from "./time";

/**
 * The lifecycle state of a couple's membership, derived from the two
 * per-partner confirmation flags:
 *
 *   PENDING      — the couple exists but one partner has not accepted.
 *   ACTIVE       — both partners confirmed; the shared space is established.
 *   DISCONNECTED — a partner disconnected (Milestone 1). The row is kept
 *                  for audit, but it grants NO access: membership resolution
 *                  only ever returns PENDING/ACTIVE couples, so an
 *                  ex-partner immediately loses every shared resource and
 *                  both people may pair again.
 */
export const coupleStatusSchema = z.enum(["PENDING", "ACTIVE", "DISCONNECTED"]);

export type CoupleStatus = z.infer<typeof coupleStatusSchema>;

export function deriveCoupleStatus(
  aConfirmed: boolean,
  bConfirmed: boolean,
): "PENDING" | "ACTIVE" {
  return aConfirmed && bConfirmed ? "ACTIVE" : "PENDING";
}

/**
 * The persisted shape of a couple as stored by the repository layer.
 *
 * A couple is a shared domain entity owned by two partners; it is never
 * reduced to one user. COUPLE-014 establishes the minimum identity: a stable
 * couple identifier and the two member identities. COUPLE-015 adds the
 * membership lifecycle: each partner confirms their own membership, so no
 * client can bind a non-consenting user into a couple. Future shared
 * resources (dates, memories, customization) attach to this entity without
 * changing it.
 */
export interface CoupleRecord {
  id: string;
  partnerAId: string;
  partnerBId: string;
  aConfirmed: boolean;
  bConfirmed: boolean;
  status: CoupleStatus;
  pairedAt: string | null;
  disconnectedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * While membership is PENDING exactly one partner has not accepted yet. The
 * view exposes that user id so clients can render who must accept. It is
 * absent once the couple is ACTIVE.
 */
export function deriveAwaitingPartnerId(record: CoupleRecord): string | undefined {
  if (record.status !== "PENDING") {
    return undefined;
  }
  return record.aConfirmed ? record.partnerBId : record.partnerAId;
}

export const couplePartnerSchema = z.object({
  id: idSchema,
});

export type CouplePartner = z.infer<typeof couplePartnerSchema>;

/**
 * The authoritative couple view shared with both partners over HTTP. It
 * exposes the couple identity, each partner's identity, and the membership
 * lifecycle state. Partner presence is not implemented yet, so only the
 * minimum partner-space information is present.
 */
export const coupleViewSchema = z.object({
  id: idSchema,
  partnerA: couplePartnerSchema,
  partnerB: couplePartnerSchema,
  status: coupleStatusSchema,
  awaitingPartnerId: idSchema.optional(),
  pairedAt: isoTimestampSchema.optional(),
  disconnectedAt: isoTimestampSchema.optional(),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
});

export type CoupleView = z.infer<typeof coupleViewSchema>;

export function toCoupleView(record: CoupleRecord): CoupleView {
  return {
    id: record.id,
    partnerA: { id: record.partnerAId },
    partnerB: { id: record.partnerBId },
    status: record.status,
    ...(record.status === "PENDING"
      ? { awaitingPartnerId: deriveAwaitingPartnerId(record) }
      : {}),
    ...(record.pairedAt !== null ? { pairedAt: record.pairedAt } : {}),
    ...(record.disconnectedAt !== null ? { disconnectedAt: record.disconnectedAt } : {}),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}
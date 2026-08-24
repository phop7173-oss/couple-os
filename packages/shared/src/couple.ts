import { z } from "zod";
import { idSchema } from "./ids";
import { isoTimestampSchema } from "./time";

/**
 * The lifecycle state of a couple's membership, derived from the two
 * per-partner confirmation flags:
 *
 *   PENDING — the couple exists but one partner has not accepted membership.
 *   ACTIVE  — both partners confirmed; the shared space is fully established.
 *
 * A couple never returns to PENDING once ACTIVE, and leaving dissolves the
 * couple entirely (both partners return to "no couple").
 */
export const coupleStatusSchema = z.enum(["PENDING", "ACTIVE"]);

export type CoupleStatus = z.infer<typeof coupleStatusSchema>;

export function deriveCoupleStatus(aConfirmed: boolean, bConfirmed: boolean): CoupleStatus {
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
  createdAt: string;
  updatedAt: string;
}

/**
 * While membership is PENDING exactly one partner has not accepted yet. The
 * view exposes that user id so clients can render who must accept. It is
 * absent once the couple is ACTIVE.
 */
export function deriveAwaitingPartnerId(record: CoupleRecord): string | undefined {
  if (deriveCoupleStatus(record.aConfirmed, record.bConfirmed) === "ACTIVE") {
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
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
});

export type CoupleView = z.infer<typeof coupleViewSchema>;

export function toCoupleView(record: CoupleRecord): CoupleView {
  const status = deriveCoupleStatus(record.aConfirmed, record.bConfirmed);
  return {
    id: record.id,
    partnerA: { id: record.partnerAId },
    partnerB: { id: record.partnerBId },
    status,
    ...(status === "PENDING" ? { awaitingPartnerId: deriveAwaitingPartnerId(record) } : {}),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}
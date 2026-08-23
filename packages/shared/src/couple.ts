import { z } from "zod";
import { idSchema } from "./ids";
import { isoTimestampSchema } from "./time";

/**
 * The persisted shape of a couple as stored by the repository layer.
 *
 * A couple is a shared domain entity owned by two partners; it is never
 * reduced to one user. COUPLE-014 establishes the minimum identity: a stable
 * couple identifier and the two member identities. Future shared resources
 * (dates, memories, customization) attach to this entity without changing it.
 */
export interface CoupleRecord {
  id: string;
  partnerAId: string;
  partnerBId: string;
  createdAt: string;
  updatedAt: string;
}

export const couplePartnerSchema = z.object({
  id: idSchema,
});

export type CouplePartner = z.infer<typeof couplePartnerSchema>;

/**
 * The authoritative couple view shared with both partners over HTTP. It
 * exposes the couple identity and each partner's identity; partner presence
 * is not implemented yet, so only the minimum partner-space information is
 * present.
 */
export const coupleViewSchema = z.object({
  id: idSchema,
  partnerA: couplePartnerSchema,
  partnerB: couplePartnerSchema,
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
});

export type CoupleView = z.infer<typeof coupleViewSchema>;

export function toCoupleView(record: CoupleRecord): CoupleView {
  return {
    id: record.id,
    partnerA: { id: record.partnerAId },
    partnerB: { id: record.partnerBId },
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}
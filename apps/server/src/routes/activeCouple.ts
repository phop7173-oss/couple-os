import type { CoupleRecord } from "@couple-os/shared";
import type { CoupleStore } from "@couple-os/db";

/**
 * Resolves the caller's ACTIVE couple, or null. Shared resources (Movie
 * Dates, shared dates, realtime rooms) require ACTIVE membership:
 * PENDING couples have not both consented yet, and DISCONNECTED couples
 * grant no access at all (ex-partner revocation, Milestone 1).
 */
export async function getActiveCouple(
  couples: CoupleStore,
  userId: string,
): Promise<CoupleRecord | null> {
  const couple = await couples.getForUser(userId);
  if (couple === null || couple.status !== "ACTIVE") {
    return null;
  }
  return couple;
}

/** True when the record's partners are exactly this couple's partners. */
export function partnersMatchCouple(
  couple: CoupleRecord,
  partnerAId: string,
  partnerBId: string,
): boolean {
  return (
    (couple.partnerAId === partnerAId && couple.partnerBId === partnerBId) ||
    (couple.partnerAId === partnerBId && couple.partnerBId === partnerAId)
  );
}

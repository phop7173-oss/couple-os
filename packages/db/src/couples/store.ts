import type { CoupleRecord } from "@couple-os/shared";

export class UserAlreadyInCoupleError extends Error {
  constructor() {
    super("User is already part of a couple");
    this.name = "UserAlreadyInCoupleError";
  }
}

export class NotCoupleMemberError extends Error {
  constructor() {
    super("User is not a member of this couple");
    this.name = "NotCoupleMemberError";
  }
}

export interface CreateCoupleInput {
  id: string;
  partnerAId: string;
  partnerBId: string;
  /**
   * The partner whose membership is confirmed at creation time: the
   * authenticated caller who established the couple. The other partner must
   * accept through `confirmMembership` before the couple becomes ACTIVE.
   */
  confirmedBy: "A" | "B";
}

/**
 * Persistence boundary for couple identity and membership lifecycle. The
 * server is the single source of truth: membership is always resolved from
 * the authenticated user, never from a client-supplied couple id.
 *
 * Lifecycle: create (creator confirmed, PENDING) → confirmMembership
 * (other partner accepts, ACTIVE) → disconnect (either partner ends it;
 * DISCONNECTED row kept for audit but grants no access and blocks nobody
 * from pairing again). `getForUser` therefore only returns PENDING/ACTIVE
 * couples — membership resolution can never resurrect an ex-partner.
 *
 * Implementations:
 * - `PostgresCoupleStore` — durable storage (production posture).
 * - `InMemoryCoupleStore` — explicit non-persistent dev/test store used when
 *   no PostgreSQL connection is configured. It never claims to be a database.
 */
export interface CoupleStore {
  create(input: CreateCoupleInput): Promise<CoupleRecord>;
  getById(id: string): Promise<CoupleRecord | null>;
  getForUser(userId: string): Promise<CoupleRecord | null>;
  isMember(input: { id: string; userId: string }): Promise<boolean>;
  /** Confirms the caller's own membership. Idempotent for an already-confirmed member. */
  confirmMembership(input: { id: string; userId: string }): Promise<CoupleRecord>;
  /**
   * Disconnects the couple (Milestone 1): status becomes DISCONNECTED,
   * both partners immediately lose membership-resolved access to every
   * shared resource. Idempotent for an already-disconnected couple.
   */
  disconnect(id: string): Promise<CoupleRecord>;
  /** Back-compat alias for disconnect (legacy leave flow). */
  remove(id: string): Promise<void>;
}
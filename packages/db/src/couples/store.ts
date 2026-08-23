import type { CoupleRecord } from "@couple-os/shared";

export class UserAlreadyInCoupleError extends Error {
  constructor() {
    super("User is already part of a couple");
    this.name = "UserAlreadyInCoupleError";
  }
}

export interface CreateCoupleInput {
  id: string;
  partnerAId: string;
  partnerBId: string;
}

/**
 * Persistence boundary for couple identity. The server is the single source
 * of truth: membership is always resolved from the authenticated user, never
 * from a client-supplied couple id.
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
}
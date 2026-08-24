import type { DateRecord, DateStatus } from "@couple-os/shared";

export interface CreateDateInput {
  id: string;
  coupleId: string;
  title: string;
  scheduledFor: string;
  notes?: string | null;
  location?: string | null;
}

export interface UpdateDateStatusInput {
  coupleId: string;
  dateId: string;
  status: DateStatus;
}

/**
 * Persistence boundary for shared dates. The server is the single source of
 * truth: the owning couple is always resolved from authenticated membership
 * before anything is written here.
 *
 * Implementations:
 * - `PostgresDateStore` — durable storage (production posture).
 * - `InMemoryDateStore` — explicit non-persistent dev/test store used when
 *   no PostgreSQL connection is configured. It never claims to be a database.
 */
export interface DateStore {
  create(input: CreateDateInput): Promise<DateRecord>;
  /** All dates of one couple, ordered by their scheduled time. */
  listForCouple(coupleId: string): Promise<DateRecord[]>;
  /**
   * One date of one couple, or `null` when it does not exist. The couple
   * scope is part of the lookup itself, so another couple's date is
   * indistinguishable from a missing one.
   */
  getForCouple(coupleId: string, dateId: string): Promise<DateRecord | null>;
  /**
   * Persists one server-validated status transition for one date of one
   * couple and bumps `updatedAt`. Returns `null` when the date does not
   * belong to the couple — foreign and unknown ids are identical here too.
   * Transition legality is enforced above this boundary; this method only
   * writes already-validated transitions.
   */
  updateStatus(input: UpdateDateStatusInput): Promise<DateRecord | null>;
}

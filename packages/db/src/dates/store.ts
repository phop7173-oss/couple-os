import type { DateRecord } from "@couple-os/shared";

export interface CreateDateInput {
  id: string;
  coupleId: string;
  title: string;
  scheduledFor: string;
  notes?: string | null;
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
}

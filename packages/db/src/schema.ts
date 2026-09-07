import { boolean, pgEnum, pgTable, text } from "drizzle-orm/pg-core";

export const movieDateStatusEnum = pgEnum("movie_date_status", [
  "PENDING",
  "READY",
  "STARTED",
  "COMPLETED",
]);

/**
 * A Movie Date is owned by two partners and carries their readiness flags
 * plus the shared status. The server is the single source of truth: the
 * readiness UI and the start gate both read from here.
 *
 * Timestamps are stored as ISO-8601 text so the repository can return the
 * exact strings the API contract emits without driver-level date mapping.
 *
 * Authorization is enforced at the service/realtime boundary against
 * partner_a_id / partner_b_id; Postgres RLS is deferred until the schema
 * stabilizes (see docs/ai/TEAM.md defense-in-depth posture).
 */
export const movieDates = pgTable("movie_dates", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  partnerAId: text("partner_a_id").notNull(),
  partnerBId: text("partner_b_id").notNull(),
  aReady: boolean("a_ready").notNull().default(false),
  bReady: boolean("b_ready").notNull().default(false),
  // Fixed media source metadata (safe identity + display info only; never
  // bytes, a local path, or a private URI). Null until the creator selects
  // media.
  mediaId: text("media_id"),
  mediaFilename: text("media_filename"),
  mediaMimeType: text("media_mime_type"),
  mediaDuration: text("media_duration"),
  mediaSize: text("media_size"),
  status: movieDateStatusEnum("status").notNull().default("PENDING"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export type MovieDateRow = typeof movieDates.$inferSelect;

/**
 * A couple is the shared domain entity representing two connected partners.
 * The minimum identity is a stable couple identifier plus the two member
 * user ids. COUPLE-015 adds the membership lifecycle: each partner confirms
 * their own membership, so a couple starts PENDING (creator confirmed) and
 * becomes ACTIVE only when both partners have accepted.
 *
 * Authorization is enforced at the service boundary against partner_a_id /
 * partner_b_id — a user's couple is always resolved from their membership,
 * never from a client-supplied couple id.
 */
export const couples = pgTable("couples", {
  id: text("id").primaryKey(),
  partnerAId: text("partner_a_id").notNull(),
  partnerBId: text("partner_b_id").notNull(),
  aConfirmed: boolean("a_confirmed").notNull().default(false),
  bConfirmed: boolean("b_confirmed").notNull().default(false),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export type CoupleRow = typeof couples.$inferSelect;

/**
 * The shared-date lifecycle (COUPLE-018). A date starts PLANNED, may become
 * ACTIVE, and ends COMPLETED or CANCELLED. Transitions are validated
 * server-side via the shared transition map; the enum only constrains what
 * may ever be stored.
 */
export const dateStatusEnum = pgEnum("date_status", [
  "PLANNED",
  "ACTIVE",
  "COMPLETED",
  "CANCELLED",
]);

/**
 * A shared date belongs to exactly one couple and is the couple's private
 * plan. COUPLE-016 establishes creation and persistence with the minimum
 * useful fields; planning/calendar/budget features attach later without
 * changing this foundation.
 *
 * The owning couple is resolved server-side from membership — never from a
 * client-supplied couple id — and authorization is enforced at the service
 * boundary against that resolved couple.
 */
export const dates = pgTable("dates", {
  id: text("id").primaryKey(),
  coupleId: text("couple_id").notNull(),
  title: text("title").notNull(),
  scheduledFor: text("scheduled_for").notNull(),
  notes: text("notes"),
  location: text("location"),
  status: dateStatusEnum("status").notNull().default("PLANNED"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export type DateRow = typeof dates.$inferSelect;
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Milestone 1 — Couple Connection Core schema.
 *
 * Timestamps are ISO-8601 text (existing convention) so repositories return
 * the exact strings the API contract emits.
 *
 * Integrity posture: every shared row carries `couple_id` with a foreign
 * key, partner/user references are foreign keys to `users`, and invite
 * codes are stored only as SHA-256 hashes. Authorization is still enforced
 * at the service boundary from authenticated membership; Postgres RLS
 * remains deferred (single server role today).
 */

export const users = pgTable(
  "users",
  {
    /** Stable id inside Couple OS: the managed provider's subject (`sub`). */
    id: text("id").primaryKey(),
    /** Provider that issued `id` ("clerk" | "supabase" | "dev" | ...). */
    authProvider: text("auth_provider").notNull(),
    authSubject: text("auth_subject").notNull(),
    displayName: text("display_name"),
    avatarUrl: text("avatar_url"),
    timezone: text("timezone"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("users_provider_subject_unique").on(table.authProvider, table.authSubject),
  ],
);

export type UserRow = typeof users.$inferSelect;

export const devices = pgTable(
  "devices",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Stable per-installation id from the device SecureStore. */
    installationId: text("installation_id").notNull(),
    name: text("name").notNull(),
    platform: text("platform").notNull(),
    /** Public per-device key only (future E2EE); private key never leaves device. */
    publicKey: text("public_key"),
    createdAt: text("created_at").notNull(),
    lastSeenAt: text("last_seen_at").notNull(),
    revokedAt: text("revoked_at"),
  },
  (table) => [
    uniqueIndex("devices_user_installation_unique").on(table.userId, table.installationId),
    index("devices_user_idx").on(table.userId),
  ],
);

export type DeviceRow = typeof devices.$inferSelect;

export const coupleStatusEnum = pgEnum("couple_status", [
  "PENDING",
  "ACTIVE",
  "DISCONNECTED",
]);

/**
 * A couple is the shared domain entity representing two connected partners.
 * Lifecycle (COUPLE-015 + Milestone 1): PENDING (one side unconfirmed) →
 * ACTIVE (both confirmed / invite accepted) → DISCONNECTED (either partner
 * disconnects; row kept for audit, grants no access, both may re-pair).
 */
export const couples = pgTable(
  "couples",
  {
    id: text("id").primaryKey(),
    partnerAId: text("partner_a_id")
      .notNull()
      .references(() => users.id),
    partnerBId: text("partner_b_id")
      .notNull()
      .references(() => users.id),
    aConfirmed: boolean("a_confirmed").notNull().default(false),
    bConfirmed: boolean("b_confirmed").notNull().default(false),
    status: coupleStatusEnum("status").notNull().default("PENDING"),
    pairedAt: text("paired_at"),
    disconnectedAt: text("disconnected_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("couples_partner_a_idx").on(table.partnerAId),
    index("couples_partner_b_idx").on(table.partnerBId),
  ],
);

export type CoupleRow = typeof couples.$inferSelect;

/**
 * Single-use pairing invites. Only the SHA-256 hash of the code is stored;
 * the plaintext is returned to the inviter once. Accepting consumes the
 * invite and creates the ACTIVE couple in the same transaction.
 */
export const invites = pgTable(
  "invites",
  {
    id: text("id").primaryKey(),
    inviterUserId: text("inviter_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    codeHash: text("code_hash").notNull(),
    expiresAt: text("expires_at").notNull(),
    consumedByUserId: text("consumed_by_user_id").references(() => users.id),
    consumedAt: text("consumed_at"),
    revokedAt: text("revoked_at"),
    coupleId: text("couple_id").references(() => couples.id),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("invites_code_hash_unique").on(table.codeHash),
    index("invites_inviter_idx").on(table.inviterUserId),
  ],
);

export type InviteRow = typeof invites.$inferSelect;

export const movieDateStatusEnum = pgEnum("movie_date_status", [
  "PENDING",
  "READY",
  "STARTED",
  "COMPLETED",
]);

/**
 * A Movie Date belongs to one couple (`couple_id`, null only on pre-M1
 * legacy rows) and carries both partners' readiness plus shared status.
 * Access requires an ACTIVE couple whose partners match the row — a
 * disconnected ex-partner keeps no access through stale partner fields.
 */
export const movieDates = pgTable(
  "movie_dates",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    coupleId: text("couple_id").references(() => couples.id),
    partnerAId: text("partner_a_id")
      .notNull()
      .references(() => users.id),
    partnerBId: text("partner_b_id")
      .notNull()
      .references(() => users.id),
    aReady: boolean("a_ready").notNull().default(false),
    bReady: boolean("b_ready").notNull().default(false),
    mediaId: text("media_id"),
    mediaFilename: text("media_filename"),
    mediaMimeType: text("media_mime_type"),
    mediaDuration: text("media_duration"),
    mediaSize: text("media_size"),
    status: movieDateStatusEnum("status").notNull().default("PENDING"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("movie_dates_couple_idx").on(table.coupleId)],
);

export type MovieDateRow = typeof movieDates.$inferSelect;

export const dateStatusEnum = pgEnum("date_status", [
  "PLANNED",
  "ACTIVE",
  "COMPLETED",
  "CANCELLED",
]);

/** A shared date belongs to exactly one couple (FK-enforced). */
export const dates = pgTable(
  "dates",
  {
    id: text("id").primaryKey(),
    coupleId: text("couple_id")
      .notNull()
      .references(() => couples.id),
    title: text("title").notNull(),
    scheduledFor: text("scheduled_for").notNull(),
    notes: text("notes"),
    location: text("location"),
    status: dateStatusEnum("status").notNull().default("PLANNED"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("dates_couple_idx").on(table.coupleId)],
);

export type DateRow = typeof dates.$inferSelect;

/**
 * Milestone 2 — Realtime Networking Core schema.
 *
 * `couple_events` is the append-only, per-couple event log behind realtime
 * replay: `seq` is a per-couple monotonic sequence assigned atomically at
 * append (advisory-locked transaction), and
 * `(couple_id, actor_user_id, client_event_id)` uniqueness makes client
 * retries idempotent. Payloads are bounded JSON objects validated at the
 * contract layer before they reach the store.
 */
export const coupleEvents = pgTable(
  "couple_events",
  {
    id: text("id").primaryKey(),
    coupleId: text("couple_id")
      .notNull()
      .references(() => couples.id, { onDelete: "cascade" }),
    seq: integer("seq").notNull(),
    type: text("type").notNull(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => users.id),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    /** Client idempotency id; null only for server-generated entries. */
    clientEventId: text("client_event_id"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("couple_events_couple_seq_unique").on(table.coupleId, table.seq),
    uniqueIndex("couple_events_client_event_unique").on(
      table.coupleId,
      table.actorUserId,
      table.clientEventId,
    ),
    index("couple_events_couple_seq_idx").on(table.coupleId, table.seq),
  ],
);

export type CoupleEventRow = typeof coupleEvents.$inferSelect;

/**
 * Expo push registrations: one row per push token, bound to a user and
 * optionally one of their devices. Re-registering a token reassigns it
 * (device changed hands / reinstalled) and clears revocation; device
 * revocation and Expo `DeviceNotRegistered` receipts revoke tokens.
 */
export const pushRegistrations = pgTable(
  "push_registrations",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    deviceId: text("device_id").references(() => devices.id, {
      onDelete: "set null",
    }),
    token: text("token").notNull(),
    platform: text("platform").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    revokedAt: text("revoked_at"),
  },
  (table) => [
    uniqueIndex("push_registrations_token_unique").on(table.token),
    index("push_registrations_user_idx").on(table.userId),
    index("push_registrations_device_idx").on(table.deviceId),
  ],
);

export type PushRegistrationRow = typeof pushRegistrations.$inferSelect;

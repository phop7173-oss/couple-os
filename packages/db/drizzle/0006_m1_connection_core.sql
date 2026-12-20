CREATE TYPE "public"."couple_status" AS ENUM('PENDING', 'ACTIVE', 'DISCONNECTED');--> statement-breakpoint
CREATE TABLE "devices" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"installation_id" text NOT NULL,
	"name" text NOT NULL,
	"platform" text NOT NULL,
	"public_key" text,
	"created_at" text NOT NULL,
	"last_seen_at" text NOT NULL,
	"revoked_at" text
);
--> statement-breakpoint
CREATE TABLE "invites" (
	"id" text PRIMARY KEY NOT NULL,
	"inviter_user_id" text NOT NULL,
	"code_hash" text NOT NULL,
	"expires_at" text NOT NULL,
	"consumed_by_user_id" text,
	"consumed_at" text,
	"revoked_at" text,
	"couple_id" text,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"auth_provider" text NOT NULL,
	"auth_subject" text NOT NULL,
	"display_name" text,
	"avatar_url" text,
	"timezone" text,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "couples" ADD COLUMN "status" "couple_status" DEFAULT 'PENDING' NOT NULL;--> statement-breakpoint
ALTER TABLE "couples" ADD COLUMN "paired_at" text;--> statement-breakpoint
ALTER TABLE "couples" ADD COLUMN "disconnected_at" text;--> statement-breakpoint
ALTER TABLE "movie_dates" ADD COLUMN "couple_id" text;--> statement-breakpoint
-- Milestone 1 backfill: lazy-provision user stubs for every legacy partner
-- id so the new foreign keys hold, derive couple status from confirmation
-- flags, link Movie Dates to their couple, and drop shared dates whose
-- couple was already dissolved by the legacy leave flow (inaccessible
-- orphans; no membership could ever resolve to them).
INSERT INTO "users" ("id", "auth_provider", "auth_subject", "created_at", "updated_at")
SELECT DISTINCT partner_id, 'legacy', partner_id, now()::text, now()::text FROM (
  SELECT "partner_a_id" AS partner_id FROM "couples"
  UNION SELECT "partner_b_id" FROM "couples"
  UNION SELECT "partner_a_id" FROM "movie_dates"
  UNION SELECT "partner_b_id" FROM "movie_dates"
) AS legacy_partners
ON CONFLICT ("id") DO NOTHING;--> statement-breakpoint
UPDATE "couples" SET "status" = 'ACTIVE', "paired_at" = "updated_at"
WHERE "a_confirmed" AND "b_confirmed";--> statement-breakpoint
UPDATE "movie_dates" AS md SET "couple_id" = c."id" FROM "couples" AS c
WHERE (c."partner_a_id" = md."partner_a_id" AND c."partner_b_id" = md."partner_b_id")
   OR (c."partner_a_id" = md."partner_b_id" AND c."partner_b_id" = md."partner_a_id");--> statement-breakpoint
DELETE FROM "dates" WHERE "couple_id" NOT IN (SELECT "id" FROM "couples");--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_inviter_user_id_users_id_fk" FOREIGN KEY ("inviter_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_consumed_by_user_id_users_id_fk" FOREIGN KEY ("consumed_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_couple_id_couples_id_fk" FOREIGN KEY ("couple_id") REFERENCES "public"."couples"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "devices_user_installation_unique" ON "devices" USING btree ("user_id","installation_id");--> statement-breakpoint
CREATE INDEX "devices_user_idx" ON "devices" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "invites_code_hash_unique" ON "invites" USING btree ("code_hash");--> statement-breakpoint
CREATE INDEX "invites_inviter_idx" ON "invites" USING btree ("inviter_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_provider_subject_unique" ON "users" USING btree ("auth_provider","auth_subject");--> statement-breakpoint
ALTER TABLE "couples" ADD CONSTRAINT "couples_partner_a_id_users_id_fk" FOREIGN KEY ("partner_a_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "couples" ADD CONSTRAINT "couples_partner_b_id_users_id_fk" FOREIGN KEY ("partner_b_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dates" ADD CONSTRAINT "dates_couple_id_couples_id_fk" FOREIGN KEY ("couple_id") REFERENCES "public"."couples"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movie_dates" ADD CONSTRAINT "movie_dates_couple_id_couples_id_fk" FOREIGN KEY ("couple_id") REFERENCES "public"."couples"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movie_dates" ADD CONSTRAINT "movie_dates_partner_a_id_users_id_fk" FOREIGN KEY ("partner_a_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movie_dates" ADD CONSTRAINT "movie_dates_partner_b_id_users_id_fk" FOREIGN KEY ("partner_b_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "couples_partner_a_idx" ON "couples" USING btree ("partner_a_id");--> statement-breakpoint
CREATE INDEX "couples_partner_b_idx" ON "couples" USING btree ("partner_b_id");--> statement-breakpoint
CREATE INDEX "dates_couple_idx" ON "dates" USING btree ("couple_id");--> statement-breakpoint
CREATE INDEX "movie_dates_couple_idx" ON "movie_dates" USING btree ("couple_id");
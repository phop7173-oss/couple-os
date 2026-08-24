ALTER TABLE "couples" ADD COLUMN "a_confirmed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "couples" ADD COLUMN "b_confirmed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- COUPLE-015 backfill: couples created before the membership lifecycle were
-- established with both partners confirmed, so they stay ACTIVE.
UPDATE "couples" SET "a_confirmed" = true, "b_confirmed" = true;
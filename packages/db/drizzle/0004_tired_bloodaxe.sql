ALTER TYPE "public"."date_status" ADD VALUE 'ACTIVE';--> statement-breakpoint
ALTER TYPE "public"."date_status" ADD VALUE 'COMPLETED';--> statement-breakpoint
ALTER TYPE "public"."date_status" ADD VALUE 'CANCELLED';--> statement-breakpoint
ALTER TABLE "dates" ADD COLUMN "location" text;
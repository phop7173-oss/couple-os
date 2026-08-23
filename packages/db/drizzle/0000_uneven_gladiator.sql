CREATE TYPE "public"."movie_date_status" AS ENUM('PENDING', 'READY', 'STARTED', 'COMPLETED');--> statement-breakpoint
CREATE TABLE "movie_dates" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"partner_a_id" text NOT NULL,
	"partner_b_id" text NOT NULL,
	"a_ready" boolean DEFAULT false NOT NULL,
	"b_ready" boolean DEFAULT false NOT NULL,
	"status" "movie_date_status" DEFAULT 'PENDING' NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);

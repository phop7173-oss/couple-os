CREATE TYPE "public"."date_status" AS ENUM('PLANNED');--> statement-breakpoint
CREATE TABLE "dates" (
	"id" text PRIMARY KEY NOT NULL,
	"couple_id" text NOT NULL,
	"title" text NOT NULL,
	"scheduled_for" text NOT NULL,
	"notes" text,
	"status" date_status DEFAULT 'PLANNED' NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);

CREATE TABLE "couple_events" (
	"id" text PRIMARY KEY NOT NULL,
	"couple_id" text NOT NULL,
	"seq" integer NOT NULL,
	"type" text NOT NULL,
	"actor_user_id" text NOT NULL,
	"payload" jsonb NOT NULL,
	"client_event_id" text,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "push_registrations" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"device_id" text,
	"token" text NOT NULL,
	"platform" text NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL,
	"revoked_at" text
);
--> statement-breakpoint
ALTER TABLE "couple_events" ADD CONSTRAINT "couple_events_couple_id_couples_id_fk" FOREIGN KEY ("couple_id") REFERENCES "public"."couples"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "couple_events" ADD CONSTRAINT "couple_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_registrations" ADD CONSTRAINT "push_registrations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_registrations" ADD CONSTRAINT "push_registrations_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "couple_events_couple_seq_unique" ON "couple_events" USING btree ("couple_id","seq");--> statement-breakpoint
CREATE UNIQUE INDEX "couple_events_client_event_unique" ON "couple_events" USING btree ("couple_id","actor_user_id","client_event_id");--> statement-breakpoint
CREATE INDEX "couple_events_couple_seq_idx" ON "couple_events" USING btree ("couple_id","seq");--> statement-breakpoint
CREATE UNIQUE INDEX "push_registrations_token_unique" ON "push_registrations" USING btree ("token");--> statement-breakpoint
CREATE INDEX "push_registrations_user_idx" ON "push_registrations" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "push_registrations_device_idx" ON "push_registrations" USING btree ("device_id");
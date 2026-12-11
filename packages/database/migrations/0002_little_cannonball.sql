ALTER TABLE "registration_flows" ADD COLUMN "user_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "registration_flows" ADD CONSTRAINT "registration_flows_user_id_unique" UNIQUE("user_id");
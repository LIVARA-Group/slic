ALTER TYPE "public"."auth_challenge_purpose" ADD VALUE 'reauthentication';--> statement-breakpoint
ALTER TABLE "auth_challenges" ADD COLUMN "session_id" uuid;--> statement-breakpoint
ALTER TABLE "auth_challenges" ADD CONSTRAINT "auth_challenges_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;
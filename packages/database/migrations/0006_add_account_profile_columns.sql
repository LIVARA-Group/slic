ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "display_name" varchar(64);--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "bio" varchar(500);--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "image_url" varchar(2048);

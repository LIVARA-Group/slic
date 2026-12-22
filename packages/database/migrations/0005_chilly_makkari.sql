ALTER TABLE "accounts" ADD COLUMN "display_name" varchar(64);--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "bio" varchar(500);--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "image_url" varchar(2048);
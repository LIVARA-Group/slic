ALTER TYPE "public"."auth_challenge_purpose" ADD VALUE 'recovery';--> statement-breakpoint
ALTER TABLE "passkeys" DROP CONSTRAINT "passkeys_credential_id_unique";--> statement-breakpoint
CREATE UNIQUE INDEX "accounts_username_lower_uq" ON "accounts" USING btree (lower("username"));--> statement-breakpoint
CREATE UNIQUE INDEX "passkeys_credential_active_uq" ON "passkeys" USING btree ("credential_id") WHERE "passkeys"."deleted_at" IS NULL;
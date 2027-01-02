CREATE TABLE "account_recovery_phrases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"phrase_hash" varchar(64) NOT NULL,
	"confirmed_at" timestamp with time zone,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "account_recovery_phrases_account_id_unique" UNIQUE("account_id")
);
--> statement-breakpoint
DROP TABLE "recovery_tokens" CASCADE;--> statement-breakpoint
ALTER TABLE "account_recovery_phrases" ADD CONSTRAINT "account_recovery_phrases_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;
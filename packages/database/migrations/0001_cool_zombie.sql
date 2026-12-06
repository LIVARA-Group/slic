CREATE TABLE "registration_flows" (
	"id" uuid PRIMARY KEY NOT NULL,
	"flow_id" uuid NOT NULL,
	"username" varchar(32) NOT NULL,
	"email" varchar(255) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "registration_flows_flow_id_unique" UNIQUE("flow_id")
);
--> statement-breakpoint
CREATE INDEX "registration_flows_expires_at_idx" ON "registration_flows" USING btree ("expires_at");
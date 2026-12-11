CREATE TABLE "vin_reports" (
	"id" serial PRIMARY KEY NOT NULL,
	"vin_hash" text NOT NULL,
	"vin_masked" text NOT NULL,
	"token" text NOT NULL,
	"report" jsonb NOT NULL,
	"searches" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "vin_reports_hash_idx" ON "vin_reports" USING btree ("vin_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "vin_reports_token_uq" ON "vin_reports" USING btree ("token");
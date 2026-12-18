CREATE TABLE "flood_checks" (
	"key" text PRIMARY KEY NOT NULL,
	"result" jsonb NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL
);

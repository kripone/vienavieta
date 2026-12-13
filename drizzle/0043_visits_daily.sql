CREATE TABLE "visits_daily" (
	"day" date NOT NULL,
	"source" text NOT NULL,
	"medium" text DEFAULT '' NOT NULL,
	"campaign" text DEFAULT '' NOT NULL,
	"path" text DEFAULT '/' NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "visits_daily_day_source_medium_campaign_path_pk" PRIMARY KEY("day","source","medium","campaign","path")
);

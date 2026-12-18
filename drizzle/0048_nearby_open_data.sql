CREATE TABLE "energy_certs" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"valid" boolean NOT NULL,
	"issued" date,
	"valid_to" date,
	"address" text NOT NULL,
	"addr_slug" text NOT NULL,
	"house_key" text NOT NULL,
	"building_type" text,
	"energy_class" text,
	"heating_kwh_m2" real,
	"primary_kwh_m2" real,
	"built_year" smallint,
	"rebuilt_year" smallint,
	"floors" smallint,
	"area_m2" real
);
--> statement-breakpoint
CREATE TABLE "pois" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"name" text,
	"lat" double precision NOT NULL,
	"lon" double precision NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transit_stops" (
	"id" text PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"name" text NOT NULL,
	"lat" double precision NOT NULL,
	"lon" double precision NOT NULL,
	"modes" text[] DEFAULT '{}'::text[] NOT NULL,
	"routes" text[] DEFAULT '{}'::text[] NOT NULL,
	"departures" integer DEFAULT 0 NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "energy_certs_house_idx" ON "energy_certs" USING btree ("house_key");--> statement-breakpoint
CREATE INDEX "pois_geo_idx" ON "pois" USING btree ("lat","lon");--> statement-breakpoint
CREATE INDEX "pois_kind_idx" ON "pois" USING btree ("kind");--> statement-breakpoint
CREATE INDEX "transit_stops_geo_idx" ON "transit_stops" USING btree ("lat","lon");
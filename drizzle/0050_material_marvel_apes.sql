CREATE TABLE "cad_props" (
	"pro_nr" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"address" text,
	"main_obj" text,
	"building_nr" text,
	"land_m2" integer,
	"flat_m2" numeric(8, 1),
	"building_m2" numeric(9, 1),
	"floor" smallint,
	"floors" smallint,
	"built_year" smallint,
	"building_use" text,
	"land_use" text,
	"cad_value" integer,
	"cad_value_type" text
);
--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "cad_nr" text;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "cad_building" text;
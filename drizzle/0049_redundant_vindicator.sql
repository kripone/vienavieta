ALTER TABLE "listings" ADD COLUMN "dist_stop" smallint;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "dist_school" smallint;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "dist_kindergarten" smallint;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "dist_shop" smallint;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "dist_park" smallint;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "energy_class" text;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "nearby_at" timestamp with time zone;
ALTER TABLE "gis_data" ADD COLUMN "source_key" text;--> statement-breakpoint
UPDATE "gis_data" SET "source_key" = "asset_key" WHERE "asset_key" IS NOT NULL AND "source_key" IS NULL;

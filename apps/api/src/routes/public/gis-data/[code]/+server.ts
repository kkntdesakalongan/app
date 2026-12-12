import { defineRoute, notFound } from "@southneuhof/sprindle";
import { eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { getObjectBytes } from "../../../../storage/s3";
import { gisData } from "../../../(authenticated)/gis-data/gis-data.table";
import { gisCodeSchema, gisFeatureCollectionSchema, isGisTileDataset } from "@kalongan/gis";
import { z } from "zod/v4";
export const GET = defineRoute({
  params: z.object({ code: gisCodeSchema }),
  response: { contentType: "application/geo+json", schema: gisFeatureCollectionSchema },
  action: async ({ c, params: { code } }) => {
    if (isGisTileDataset(code)) throw notFound();
    const [row] = await getDb().select().from(gisData).where(eq(gisData.code, code));
    if (!row?.assetKey) throw notFound();
    const bytes = await getObjectBytes(row.assetKey);
    c.header("Content-Type", "application/geo+json");
    c.header("Vary", "Accept-Encoding", { append: true });
    c.header("Cache-Control", "no-cache");
    return c.body(new Uint8Array(bytes).buffer);
  },
});

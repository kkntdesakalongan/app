import { defineRoute } from "@southneuhof/sprindle";
import { and, inArray, isNotNull } from "drizzle-orm";
import { getDb } from "../../../db";
import { gisRecord } from "../../../gis/records";
import { gisData } from "../../(authenticated)/gis-data/gis-data.table";
import { gisDatasetCodes, isGisTileDataset } from "@kalongan/gis";
import { gisDataSelectSchema } from "../../(authenticated)/gis-data/schema";
import { z } from "zod/v4";
export const GET = defineRoute({
  response: z.object({ data: z.array(gisDataSelectSchema.extend({ url: z.url() })) }),
  action: async ({ c }) => {
    const rows = await getDb()
      .select()
      .from(gisData)
      .where(and(inArray(gisData.code, gisDatasetCodes), isNotNull(gisData.assetKey)))
      .orderBy(gisData.code);
    const baseUrl = new URL(c.req.url);
    if (c.req.header("x-forwarded-proto") === "https") baseUrl.protocol = "https:";
    return {
      data: rows.map((row) => ({
        ...gisRecord(row),
        url: new URL(`./gis-data/${row.code}${isGisTileDataset(row.code) ? "/tiles" : ""}`, baseUrl).toString(),
      })),
    };
  },
});

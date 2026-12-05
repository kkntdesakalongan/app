import { list } from "@southneuhof/sprindle";
import { inArray } from "drizzle-orm";
import { getDb } from "../../../../db";
import { requirePermission } from "../../../../identity";
import { gisData } from "../gis-data.table";
import { gisDatasetCodes } from "../schema";
export const GET = list({
  authorize: requirePermission("view-gis-data"),
  run: async () => {
    const rows = await getDb().select().from(gisData).where(inArray(gisData.code, gisDatasetCodes)).orderBy(gisData.code);
    return { data: rows, total: rows.length };
  },
});

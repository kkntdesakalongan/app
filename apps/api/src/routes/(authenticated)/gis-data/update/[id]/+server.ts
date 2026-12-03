import { readJsonBody } from "../../../../../request-body";
import { randomUUID } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { defineRoute, notFound, validationError } from "@southneuhof/sprindle";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "../../../../../db";
import { requireOrgIdentity, requirePermission } from "../../../../../identity";
import { putObject, deleteObject } from "../../../../../storage/s3";
import { prepareTileArchive } from "../../../../../gis/tiles";
import { gisRecord } from "../../../../../gis/records";
import { gisData } from "../../gis-data.table";
import { gisCodeSchema, gisCompressedUpdateSchema, gisDatasetUpdateSchema, gisMaxUploadBytes, gisTileUpdateSchema, gisUploadSchema, isGisTileDataset, type GisDatasetCode } from "../../schema";

function readCompressedGis(body: Record<string, unknown>) {
  const { filename, gzipBase64 } = gisCompressedUpdateSchema.parse(body);
  try {
    const decoded = gunzipSync(Buffer.from(atob(gzipBase64), "latin1"), { maxOutputLength: gisMaxUploadBytes });
    const data: unknown = JSON.parse(decoded.toString("utf8"));
    return { filename, data };
  } catch {
    throw validationError("Berkas GIS terkompresi tidak valid atau melebihi 25 MiB.");
  }
}
async function prepareGeoJson(code: GisDatasetCode, body: Record<string, unknown>) {
  const input = gisDatasetUpdateSchema(code).parse("gzipBase64" in body ? readCompressedGis(body) : body);
  const key = `gis/${code}/${randomUUID()}.geojson`;
  await putObject(key, new TextEncoder().encode(JSON.stringify(input.data)), "application/geo+json");
  return { key, filename: input.filename, featureCount: input.data.features.length };
}

export const PATCH = defineRoute({
  openapi: { requestBody: gisUploadSchema },
  authorize: requirePermission("update-gis-data"),
  action: async (args) => {
    const { c } = args;
    const code = gisCodeSchema.parse(c.req.param("id"));
    const body = await readJsonBody(c);
    const [current] = await getDb().select().from(gisData).where(eq(gisData.code, code));
    if (!current) throw notFound();
    let asset: { key: string; filename: string; featureCount: number; stagingKey?: string };
    if (isGisTileDataset(code)) {
      const input = gisTileUpdateSchema.parse(body);
      const { userId } = await requireOrgIdentity(args);
      asset = { ...await prepareTileArchive(code, userId, input.tileKey), filename: input.filename };
    } else {
      if ("tileKey" in body) throw validationError("Dataset ini memerlukan GeoJSON.");
      asset = await prepareGeoJson(code, body);
    }
    const { key, filename, featureCount } = asset;
    let saved: typeof gisData.$inferSelect | undefined;
    try {
      [saved] = await getDb()
        .update(gisData)
        .set({
          assetKey: key,
          filename,
          featureCount,
          updatedAt: new Date().toISOString(),
        })
        .where(
          and(
            eq(gisData.code, code),
            current.assetKey === null
              ? isNull(gisData.assetKey)
              : eq(gisData.assetKey, current.assetKey),
          ),
        )
        .returning();
      if (!saved) throw validationError("The GIS dataset changed. Refresh before uploading again.");
    } catch (error) {
      const [active] = await getDb().select().from(gisData).where(eq(gisData.code, code));
      if (active?.assetKey === key) saved = active;
      else {
        await deleteObject(key);
        throw error;
      }
    }
    if (!saved) throw notFound();
    let cleanupWarning: string | undefined;
    const obsolete = [asset.stagingKey, current.assetKey?.startsWith(`gis/${code}/`) ? current.assetKey : undefined];
    for (const obsoleteKey of obsolete) {
      if (!obsoleteKey) continue;
      try {
        await deleteObject(obsoleteKey);
      } catch {
        cleanupWarning = "Data tersimpan. Berkas versi sebelumnya belum dapat dibersihkan.";
      }
    }
    return c.json({ ...gisRecord(saved), ...(cleanupWarning ? { cleanupWarning } : {}) });
  },
});

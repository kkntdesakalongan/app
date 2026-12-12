import { randomUUID } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { defineRoute, errorEnvelopeSchema, HttpError, notFound, validationError } from "@southneuhof/sprindle";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod/v4";
import { getDb } from "../../../../../db";
import { requireOrgIdentity, requirePermission } from "../../../../../identity";
import { putObject, deleteObject } from "../../../../../storage/s3";
import { prepareTileArchive } from "../../../../../gis/tiles";
import { gisRecord } from "../../../../../gis/records";
import { gisData } from "../../gis-data.table";
import { gisCodeSchema, gisDatasetProperties, gisFeatureCollectionSchema, gisMaxUploadBytes, gisUploadSchema, isGisTileDataset, type GisDatasetCode } from "@kalongan/gis";
import { gisDataSelectSchema } from "../../schema";

function readCompressedGis(gzipBase64: string) {
  let data: unknown;
  try {
    const decoded = gunzipSync(Buffer.from(atob(gzipBase64), "latin1"), { maxOutputLength: gisMaxUploadBytes });
    data = JSON.parse(decoded.toString("utf8"));
  } catch {
    throw validationError("Berkas GIS terkompresi tidak valid atau melebihi 25 MiB.");
  }
  return gisFeatureCollectionSchema.parse(data);
}

async function prepareGeoJson(code: GisDatasetCode, body: Exclude<z.output<typeof gisUploadSchema>, { tileKey: string }>) {
  const input = gisDatasetProperties(code).parse("gzipBase64" in body ? { filename: body.filename, data: readCompressedGis(body.gzipBase64) } : body);
  const key = `gis/${code}/${randomUUID()}.geojson`;
  await putObject(key, new TextEncoder().encode(JSON.stringify(input.data)), "application/geo+json");
  return { key, filename: input.filename, featureCount: input.data.features.length };
}

export const PATCH = defineRoute({
  ...requirePermission("update-gis-data"),
  input: gisUploadSchema,
  response: z.object({ data: gisDataSelectSchema.extend({ cleanupWarning: z.string().optional() }) }),
  errors: { 409: errorEnvelopeSchema, 413: errorEnvelopeSchema },
  action: async (args) => {
    const { input: body } = args;
    const code = gisCodeSchema.parse(args.params.id);
    const [current] = await getDb().select().from(gisData).where(eq(gisData.code, code));
    if (!current) throw notFound();
    let asset: { key: string; filename: string; featureCount: number; stagingKey?: string };
    if (isGisTileDataset(code)) {
      if (!("tileKey" in body)) throw validationError("Dataset ini memerlukan arsip PMTiles.");
      const { userId } = await requireOrgIdentity(args);
      asset = { ...await prepareTileArchive(code, userId, body.tileKey), filename: body.filename };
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
      if (!saved) throw new HttpError(409, "conflict", { message: "The GIS dataset changed. Refresh before uploading again." });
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
    return { data: { ...gisRecord(saved), cleanupWarning } };
  },
});

import { randomUUID } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { defineRoute, errorEnvelopeSchema, HttpError, notFound, validationError } from "@southneuhof/sprindle";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod/v4";
import { getDb } from "../../../../../db";
import { requireOrgIdentity, requirePermission } from "../../../../../identity";
import { putObject, deleteObject } from "../../../../../storage/s3";
import { prepareTileArchive, prepareVectorSource } from "../../../../../gis/tiles";
import { gisRecord } from "../../../../../gis/records";
import { gisData } from "../../gis-data.table";
import {
  gisCodeSchema,
  gisDatasetProperties,
  gisFeatureCollectionSchema,
  gisMaxUploadBytes,
  gisUploadSchema,
  isGisTileDataset,
  type GisDatasetCode,
} from "@kalongan/gis";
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

async function prepareGeoJson(
  code: GisDatasetCode,
  userId: string,
  body: Extract<z.output<typeof gisUploadSchema>, { data: unknown } | { gzipBase64: string }>,
) {
  const input = gisDatasetProperties(code).parse(
    "gzipBase64" in body ? { filename: body.filename, data: readCompressedGis(body.gzipBase64) } : { filename: body.filename, data: body.data },
  );
  const { sourceKey, stagingKey } = await prepareVectorSource(code, userId, body.sourceKey, input.filename);
  const key = `gis/${code}/published/${randomUUID()}.geojson`;
  try {
    await putObject(key, new TextEncoder().encode(JSON.stringify(input.data)), "application/geo+json");
  } catch (error) {
    await deleteObject(sourceKey).catch(() => {});
    throw error;
  }
  return { key, sourceKey, stagingKey, filename: input.filename, featureCount: input.data.features.length };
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
    const { userId } = await requireOrgIdentity(args);
    let asset: { key: string; sourceKey: string; stagingKey: string; filename: string; featureCount: number };
    if (isGisTileDataset(code)) {
      if ("data" in body || "gzipBase64" in body) throw validationError("Dataset ini memerlukan arsip PMTiles.");
      asset = { ...(await prepareTileArchive(code, userId, body.sourceKey)), filename: body.filename };
    } else {
      if (!("data" in body) && !("gzipBase64" in body)) throw validationError("Dataset ini memerlukan data vektor GeoJSON.");
      asset = await prepareGeoJson(code, userId, body);
    }
    const { key, sourceKey, filename, featureCount } = asset;
    let saved: typeof gisData.$inferSelect | undefined;
    try {
      [saved] = await getDb()
        .update(gisData)
        .set({
          assetKey: key,
          sourceKey,
          filename,
          featureCount,
          updatedAt: new Date().toISOString(),
        })
        .where(
          and(
            eq(gisData.code, code),
            current.assetKey === null ? isNull(gisData.assetKey) : eq(gisData.assetKey, current.assetKey),
          ),
        )
        .returning();
      if (!saved) throw new HttpError(409, "conflict", { message: "The GIS dataset changed. Refresh before uploading again." });
    } catch (error) {
      const [active] = await getDb().select().from(gisData).where(eq(gisData.code, code));
      if (active?.assetKey === key) saved = active;
      else {
        for (const createdKey of new Set([key, sourceKey])) {
          await deleteObject(createdKey).catch(() => {});
        }
        throw error;
      }
    }
    if (!saved) throw notFound();
    let cleanupWarning: string | undefined;
    const obsolete = new Set<string>([asset.stagingKey]);
    if (current.assetKey?.startsWith(`gis/${code}/`)) obsolete.add(current.assetKey);
    if (current.sourceKey?.startsWith(`gis/${code}/`)) obsolete.add(current.sourceKey);
    obsolete.delete(key);
    obsolete.delete(sourceKey);
    for (const obsoleteKey of obsolete) {
      try {
        await deleteObject(obsoleteKey);
      } catch {
        cleanupWarning = "Data tersimpan. Berkas versi sebelumnya belum dapat dibersihkan.";
      }
    }
    return { data: { ...gisRecord(saved), cleanupWarning } };
  },
});

import { z } from "zod/v4";
import { defineRoute, notFound } from "@southneuhof/sprindle";
import { eq } from "drizzle-orm";
import { getDb } from "../../../../../db";
import { maxTileRangeBytes, storageStatus } from "../../../../../gis/tiles";
import { getObjectRange, getObjectSize } from "../../../../../storage/s3";
import { gisData } from "../../../../(authenticated)/gis-data/gis-data.table";
import { isGisTileDataset } from "@kalongan/gis";

export const GET = defineRoute({
  response: { status: 206, contentType: "application/octet-stream", schema: z.string().meta({ format: "binary" }) },
  errors: { 416: z.void() },
  action: async ({ c, params: { code } }) => {
    if (!isGisTileDataset(code)) throw notFound();
    const [row] = await getDb().select({ key: gisData.assetKey }).from(gisData).where(eq(gisData.code, code));
    if (!row?.key) throw notFound();
    const range = c.req.header("Range")?.match(/^bytes=(\d+)-(\d+)$/i);
    const start = Number(range?.[1]);
    const end = Number(range?.[2]);
    c.header("Accept-Ranges", "bytes");
    c.header("Cache-Control", "no-cache");
    if (Number.isSafeInteger(start) && Number.isSafeInteger(end) && start <= end && end - start < maxTileRangeBytes) {
      try {
        const { bytes, size, etag } = await getObjectRange(row.key, start, end);
        c.header("Content-Range", `bytes ${start}-${start + bytes.length - 1}/${size}`);
        c.header("Content-Length", String(bytes.length));
        c.header("Content-Type", "application/octet-stream");
        c.header("ETag", etag ?? `"${row.key}"`);
        return c.body(new Uint8Array(bytes).buffer, 206);
      } catch (error) {
        if (storageStatus(error) !== 416) throw error;
      }
    }
    const size = await getObjectSize(row.key);
    if (size !== undefined) c.header("Content-Range", `bytes */${size}`);
    return c.body(null, 416);
  },
});

import { randomUUID } from "node:crypto";
import { defineRoute, notFound } from "@southneuhof/sprindle";
import { eq } from "drizzle-orm";
import { getDb } from "../../../../../db";
import { tileStagingPrefix } from "../../../../../gis/tiles";
import { requireOrgIdentity, requirePermission } from "../../../../../identity";
import { readJsonBody } from "../../../../../request-body";
import { createPresignedUpload } from "../../../../../storage/s3";
import { gisData } from "../../gis-data.table";
import { gisTileFilenameSchema, isGisTileDataset } from "../../schema";

export const POST = defineRoute({
  authorize: requirePermission("update-gis-data"),
  openapi: { requestBody: gisTileFilenameSchema },
  action: async (args) => {
    const { c } = args;
    const code = c.req.param("id");
    if (!code || !isGisTileDataset(code)) throw notFound();
    gisTileFilenameSchema.parse(await readJsonBody(c));
    const [row] = await getDb().select({ code: gisData.code }).from(gisData).where(eq(gisData.code, code));
    if (!row) throw notFound();
    const { userId } = await requireOrgIdentity(args);
    const key = `${tileStagingPrefix(code, userId)}${randomUUID()}`;
    const { url } = await createPresignedUpload({ key, contentType: "application/octet-stream", createOnly: true });
    return c.json({ url, key });
  },
});

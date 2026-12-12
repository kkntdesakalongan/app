import { randomUUID } from 'node:crypto'
import { gisTileFilenameSchema, isGisTileDataset } from '@kalongan/gis'
import { defineRoute, notFound } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { tileStagingPrefix } from '../../../../../gis/tiles'
import { requireOrgIdentity, requirePermission } from '../../../../../identity'
import { createPresignedUpload } from '../../../../../storage/s3'
import { gisData } from '../../gis-data.table'

export const POST = defineRoute({
  ...requirePermission('update-gis-data'),
  input: gisTileFilenameSchema,
  response: z.object({ data: z.object({ url: z.url(), key: z.string() }) }),
  action: async (args) => {
    const code = args.params.id
    if (!isGisTileDataset(code)) throw notFound()
    const [row] = await getDb().select({ code: gisData.code }).from(gisData).where(eq(gisData.code, code))
    if (!row) throw notFound()
    const { userId } = await requireOrgIdentity(args)
    const key = `${tileStagingPrefix(code, userId)}${randomUUID()}`
    const { url } = await createPresignedUpload({ key, contentType: 'application/octet-stream', createOnly: true })
    return { data: { url, key } }
  },
})

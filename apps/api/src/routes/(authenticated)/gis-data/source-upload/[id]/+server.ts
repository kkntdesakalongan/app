import { randomUUID } from 'node:crypto'
import { gisCodeSchema, gisSourceFilenameSchema, gisTileFilenameSchema, gisVectorFilenameSchema, isGisTileDataset } from '@kalongan/gis'
import { defineRoute, notFound, validationError } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { sourceExtension, sourceStagingPrefix } from '../../../../../gis/tiles'
import { requireOrgIdentity, requirePermission } from '../../../../../identity'
import { createPresignedUpload } from '../../../../../storage/s3'
import { gisData } from '../../gis-data.table'

export const POST = defineRoute({
  ...requirePermission('update-gis-data'),
  input: gisSourceFilenameSchema,
  response: z.object({ data: z.object({ url: z.url(), key: z.string() }) }),
  action: async (args) => {
    const parsedCode = gisCodeSchema.safeParse(args.params.id)
    if (!parsedCode.success) throw notFound()
    const code = parsedCode.data
    const [row] = await getDb().select({ code: gisData.code }).from(gisData).where(eq(gisData.code, code))
    if (!row) throw notFound()
    const validator = isGisTileDataset(code) ? gisTileFilenameSchema : gisVectorFilenameSchema
    const checked = validator.safeParse(args.input)
    if (!checked.success) {
      throw validationError(checked.error.issues[0]?.message ?? 'Format berkas sumber tidak sesuai dengan tipe dataset.')
    }
    const { userId } = await requireOrgIdentity(args)
    const extension = sourceExtension(checked.data.filename)
    const key = `${sourceStagingPrefix(code, userId)}${randomUUID()}.${extension}`
    const { url } = await createPresignedUpload({ key, contentType: 'application/octet-stream', createOnly: true })
    return { data: { url, key } }
  },
})

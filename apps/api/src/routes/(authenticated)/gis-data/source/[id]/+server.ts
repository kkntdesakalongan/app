import { gisCodeSchema } from '@kalongan/gis'
import { defineRoute, notFound } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { storageStatus } from '../../../../../gis/tiles'
import { requirePermission } from '../../../../../identity'
import { getObjectBytes } from '../../../../../storage/s3'
import { gisData } from '../../gis-data.table'

function attachmentDisposition(filename: string) {
  const safeAscii = filename.replace(/[\r\n"\\]/g, '_').replace(/[^\x20-\x7e]/g, '_') || 'gis-source'
  const encoded = encodeURIComponent(filename.replace(/[\r\n]/g, ''))
  return `attachment; filename="${safeAscii}"; filename*=UTF-8''${encoded}`
}

export const GET = defineRoute({
  ...requirePermission('view-gis-data'),
  response: { contentType: 'application/octet-stream', schema: z.string().meta({ format: 'binary' }) },
  action: async ({ c, params }) => {
    const parsedCode = gisCodeSchema.safeParse(params.id)
    if (!parsedCode.success) throw notFound()
    const code = parsedCode.data
    const [row] = await getDb()
      .select({ sourceKey: gisData.sourceKey, filename: gisData.filename })
      .from(gisData)
      .where(eq(gisData.code, code))
    if (!row?.sourceKey) throw notFound()
    let bytes: Uint8Array
    try {
      bytes = await getObjectBytes(row.sourceKey)
    } catch (error) {
      if (storageStatus(error) === 404) throw notFound()
      throw error
    }
    const extension = row.sourceKey.split('.').pop() || 'bin'
    const filename = row.filename || `${code}.${extension}`
    c.header('Content-Type', 'application/octet-stream')
    c.header('Content-Disposition', attachmentDisposition(filename))
    c.header('X-Content-Type-Options', 'nosniff')
    c.header('Cache-Control', 'private, no-store')
    return c.body(new Uint8Array(bytes).buffer)
  },
})

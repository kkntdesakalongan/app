import { createSelectSchema } from 'drizzle-orm/zod'
import { z } from 'zod/v4'
import { gisData } from './gis-data.table'

export const gisStoredRecordSchema = createSelectSchema(gisData)
export const gisDataSelectSchema = gisStoredRecordSchema
  .omit({ assetKey: true })
  .extend({ name: z.string(), layers: z.array(z.string()), available: z.boolean() })

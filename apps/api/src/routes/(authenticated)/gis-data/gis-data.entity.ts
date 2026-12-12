import { defineEntity } from '@southneuhof/sprindle/entity'
import { gisData } from './gis-data.table'
import { gisStoredRecordSchema } from './schema'

export const entity = defineEntity('gis-data', {
  table: gisData,
  schemas: { select: gisStoredRecordSchema },
})

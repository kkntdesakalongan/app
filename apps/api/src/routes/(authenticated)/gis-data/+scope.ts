import { gisDatasetCodes } from '@kalongan/gis'
import { defineScope } from '@southneuhof/sprindle'
import { and, eq, inArray } from 'drizzle-orm'
import { gisRecord } from '../../../gis/records'
import { entity } from './gis-data.entity'
import { gisData } from './gis-data.table'
import { gisDataSelectSchema } from './schema'

const knownDataset = inArray(gisData.code, gisDatasetCodes)

export default defineScope({
  entity,
  read: {
    searchColumns: [gisData.code, gisData.filename],
    listWhere: () => knownDataset,
    keyWhere: (id) => and(knownDataset, eq(gisData.code, id))!,
  },
  enrich: { schema: gisDataSelectSchema, run: gisRecord },
})

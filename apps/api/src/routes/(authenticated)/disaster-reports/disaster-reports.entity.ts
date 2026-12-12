import { defineEntity } from '@southneuhof/sprindle/entity'
import { disasterReports } from './disaster-reports.table'
import { disasterReportsCreateSchema, disasterReportsUpdateSchema, disasterReportsSelectSchema } from './schema'

export const entity = defineEntity('disaster-reports', {
  table: disasterReports,
  schemas: {
    create: disasterReportsCreateSchema,
    update: disasterReportsUpdateSchema,
    select: disasterReportsSelectSchema,
  },
})

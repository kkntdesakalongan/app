import { defineRoute, errorEnvelopeSchema } from '@southneuhof/sprindle'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { disasterReports } from '../../../(authenticated)/disaster-reports/disaster-reports.table'
import { disasterReportsCreateSchema, disasterReportsSelectSchema } from '../../../(authenticated)/disaster-reports/schema'
import { categoryReferenceError } from '../../../(authenticated)/report-categories/reference-error'

export const POST = defineRoute({
  input: disasterReportsCreateSchema,
  response: { status: 201, schema: z.object({ data: disasterReportsSelectSchema.pick({ id: true }) }) },
  errors: { 413: errorEnvelopeSchema },
  error: categoryReferenceError,
  action: async ({ input }) => {
    const [data] = await getDb().insert(disasterReports).values(input).returning({ id: disasterReports.id })
    return { data }
  },
})

import { defineRoute } from '@southneuhof/sprindle'
import { z } from 'zod/v4'
import { asc } from 'drizzle-orm'
import { getDb } from '../../../db'
import { reportCategories } from '../../(authenticated)/report-categories/report-categories.table'
import { reportCategoriesSelectSchema } from '../../(authenticated)/report-categories/schema'

export const GET = defineRoute({
  response: z.object({ data: z.array(reportCategoriesSelectSchema.pick({ id: true, name: true })) }),
  action: async () => ({
    data: await getDb().select({ id: reportCategories.id, name: reportCategories.name }).from(reportCategories).orderBy(asc(reportCategories.name)),
  }),
})

import { defineEntity } from '@southneuhof/sprindle/entity'
import { reportCategories } from './report-categories.table'
import { reportCategoriesCreateSchema, reportCategoriesUpdateSchema, reportCategoriesSelectSchema } from './schema'

export const entity = defineEntity('report-categories', {
  table: reportCategories,
  schemas: {
    create: reportCategoriesCreateSchema,
    update: reportCategoriesUpdateSchema,
    select: reportCategoriesSelectSchema,
  },
})

import { defineScope } from '@southneuhof/sprindle'
import { z } from 'zod/v4'
import { getDb } from '../../../db'
import { categoryReferenceError } from '../report-categories/reference-error'
import { reportCategories } from '../report-categories/report-categories.table'
import { entity } from './disaster-reports.entity'
import { disasterReports } from './disaster-reports.table'

async function loadCategoryNames() {
  const rows = await getDb().select({ id: reportCategories.id, name: reportCategories.name }).from(reportCategories)
  return new Map(rows.map(({ id, name }) => [id, name]))
}

export default defineScope({
  entity,
  read: { searchColumns: [disasterReports.title, disasterReports.description] },
  error: categoryReferenceError,
  context: () => {
    let names: Promise<Map<string, string>>
    return { categoryNames: () => names ??= loadCategoryNames() }
  },
  enrich: {
    schema: entity.schemas.select.extend({ categoryName: z.string().nullable() }),
    run: async (record, { context }) => ({
      ...record,
      categoryName: record.categoryId ? (await context.categoryNames()).get(record.categoryId) ?? null : null,
    }),
  },
})

import { getTableColumns } from 'drizzle-orm'
import type { DataWriteHook } from '@southneuhof/sprindle'
import type { PgTable } from 'drizzle-orm/pg-core'
import type { OrgIdentity } from './identity'
import { requireOrgIdentity } from './identity'

export function auditStamp(): DataWriteHook {
  return async ({ c, entity, identity, operation }) => {
    const orgIdentity = await requireOrgIdentity({ c, identity })
    const columns = getTableColumns(entity.table as PgTable)
    return auditValues(orgIdentity, operation, columns)
  }
}

function auditValues(identity: OrgIdentity, operation: 'create' | 'update', columns: Record<string, unknown>): Record<string, unknown> {
  const has = (key: string) => key in columns
  const timestamp = new Date().toISOString()
  const values: Record<string, unknown> = {}
  if (has('updatedByUserId')) values.updatedByUserId = identity.userId
  if (has('updatedAt')) values.updatedAt = timestamp
  if (operation === 'create') {
    if (has('createdByUserId')) values.createdByUserId = identity.userId
    if (has('createdAt')) values.createdAt = timestamp
  }
  return values
}

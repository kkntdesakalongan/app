import { defineEntity } from '@southneuhof/sprindle/entity'
import { permissionSelectSchema } from './schema'
import { permissions } from './permissions.table'

export const permission = defineEntity('permissions', {
  table: permissions,
  schemas: { select: permissionSelectSchema },
})

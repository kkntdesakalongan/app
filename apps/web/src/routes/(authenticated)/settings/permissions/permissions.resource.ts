import { defineResource } from '@southneuhof/loom'
import { appDisplayPresets } from '@/configs/display-presets'
import { appLabels } from '@/configs/labels'
import { api, collectionQueryFields } from '@/framework/api'
import { permissionRoutes } from '@/framework/routeAccess'
import { z } from 'zod/v4'

const recordSchema = api.recordSchema('/permissions/detail/{id}')
const querySchema = z.object({ ...collectionQueryFields, sort: z.enum(['permissionCode', 'name']).optional() })

export const permissionResource = defineResource({
  key: 'permissions',
  identity: (record: z.output<typeof recordSchema>) => record.id,
  fields: {
    permissionCode: { label: 'Code' },
    name: { label: appLabels.name },
    description: { label: 'Description' },
    active: { label: appLabels.active, display: appDisplayPresets.active },
  },
  list: {
    ...permissionRoutes.list,
    querySchema,
    load: api.collection('/permissions/list'),
    columns: {
      permissionCode: { sortable: true },
      name: { sortable: true },
      description: { class: 'line-clamp-3 text-ellipsis' },
      active: {},
    },
  },
  detail: {
    ...permissionRoutes.detail,
    title: 'Permission',
    load: api.record('/permissions/detail/{id}'),
    fields: ['permissionCode', 'name', 'description', 'active'],
  },
})

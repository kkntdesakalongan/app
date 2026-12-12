import { defineResource } from '@southneuhof/loom'
import { z } from 'zod/v4'
import { appDisplayPresets } from '@/configs/display-presets'
import { appInputPresets } from '@/configs/input-presets'
import { api, collectionQueryFields } from '@/framework/api'
import { reportCategoryRoutes } from '@/framework/routeAccess'

const recordSchema = api.recordSchema('/report-categories/detail/{id}')
const loadDetail = api.record('/report-categories/detail/{id}')

export const resource = defineResource({
  key: 'report-categories',
  identity: (record: z.output<typeof recordSchema>) => record.id,
  fields: {
    name: { label: 'Nama', input: appInputPresets.name },
    createdAt: { label: 'Dibuat pada', display: appDisplayPresets.createdAt },
    updatedAt: { label: 'Diubah pada', display: appDisplayPresets.updatedAt },
  },
  list: {
    ...reportCategoryRoutes.list,
    querySchema: z.object({ ...collectionQueryFields, sort: z.enum(['name', 'createdAt']).optional() }),
    load: api.collection('/report-categories/list'),
    columns: { name: { sortable: true }, createdAt: {} },
  },
  create: {
    ...reportCategoryRoutes.create,
    schema: api.bodySchema('POST', '/report-categories/create'),
    fields: ['name'],
    submit: (body) => api.call('POST', '/report-categories/create', { body }),
  },
  detail: {
    ...reportCategoryRoutes.detail,
    load: loadDetail,
    fields: ['name', 'createdAt', 'updatedAt'],
  },
  update: {
    ...reportCategoryRoutes.update,
    schema: api.bodySchema('PATCH', '/report-categories/update/{id}'),
    fields: ['name'],
    load: loadDetail,
    toDraft: ({ name }) => ({ name }),
    submit: (body, { id }) => api.call('PATCH', '/report-categories/update/{id}', { params: { path: { id } }, body }),
    invalidates: ['disaster-reports'],
  },
  delete: {
    permission: api.permission('DELETE', '/report-categories/delete/{id}'),
    run: ({ id }) => api.call('DELETE', '/report-categories/delete/{id}', { params: { path: { id } } }),
  },
})

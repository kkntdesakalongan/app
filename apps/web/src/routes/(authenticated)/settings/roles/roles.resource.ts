import { defineResource } from '@southneuhof/loom'
import { appDisplayPresets } from '@/configs/display-presets'
import { appInputPresets } from '@/configs/input-presets'
import { appLabels } from '@/configs/labels'
import { api, collectionQueryFields } from '@/framework/api'
import { roleRoutes } from '@/framework/routeAccess'
import { z } from 'zod/v4'

const recordSchema = api.recordSchema('/roles/detail/{id}')
const loadDetail = api.record('/roles/detail/{id}')
const querySchema = z.object({ ...collectionQueryFields, sort: z.enum(['roleCode', 'name']).optional() })
const createSchema = api.bodySchema('POST', '/roles/create').strip()
const updateSchema = api.bodySchema('PATCH', '/roles/update/{id}').strip()
const editableFields = ['roleCode', 'name', 'description', 'active'] as const

export const roles = defineResource({
  key: 'roles',
  identity: (record: z.output<typeof recordSchema>) => record.id,
  fields: {
    roleCode: { label: 'Role Code', input: appInputPresets.code },
    name: { label: 'Role Name', input: appInputPresets.name },
    description: { label: 'Description', input: appInputPresets.description },
    active: { label: appLabels.active, display: appDisplayPresets.active, input: appInputPresets.active },
    createdAt: { label: 'Created At' },
  },
  list: {
    ...roleRoutes.list,
    querySchema,
    load: api.collection('/roles/list'),
    columns: { roleCode: { sortable: true }, name: { sortable: true }, active: {} },
  },
  create: {
    ...roleRoutes.create,
    schema: createSchema,
    fields: editableFields,
    submit: (body: z.output<typeof createSchema>) => api.call('POST', '/roles/create', { body }),
  },
  detail: {
    ...roleRoutes.detail,
    title: 'Detail Role',
    load: loadDetail,
    fields: [...editableFields, 'createdAt'],
  },
  update: {
    ...roleRoutes.update,
    schema: updateSchema,
    fields: editableFields,
    load: loadDetail,
    toDraft: ({ roleCode, name, description, active }) => ({ roleCode, name, description, active }),
    submit: (body: z.output<typeof updateSchema>, { id }) => api.call('PATCH', '/roles/update/{id}', { params: { path: { id } }, body }),
  },
  delete: { permission: api.permission('DELETE', '/roles/delete/{id}'), run: (record) => api.call('DELETE', '/roles/delete/{id}', { params: { path: { id: record.id } } }) },
})

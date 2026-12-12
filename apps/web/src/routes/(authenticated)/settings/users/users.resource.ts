import { defineResource } from '@southneuhof/loom'
import { appDisplayPresets } from '@/configs/display-presets'
import { appInputPresets } from '@/configs/input-presets'
import { appLabels } from '@/configs/labels'
import { api, collectionQueryFields } from '@/framework/api'
import { userRoutes } from '@/framework/routeAccess'
import { z } from 'zod/v4'
import { createUserFormSchema, userUpdateFormSchema } from './users.schema'

const recordSchema = api.recordSchema('/users/detail/{id}')
const loadDetail = api.record('/users/detail/{id}')
const querySchema = z.object({ ...collectionQueryFields, sort: z.enum(['name', 'email']).optional() })
const loadRoleOptions = api.collection('/roles/list')

export const users = defineResource({
  key: 'users',
  identity: (record: z.output<typeof recordSchema>) => record.id,
  fields: {
    name: { label: appLabels.name, input: appInputPresets.name },
    email: { label: appLabels.email, input: appInputPresets.email },
    statusCode: { label: appLabels.statusCode, display: appDisplayPresets.statusCode, input: appInputPresets.statusCode },
    createdAt: { label: 'Created At', display: appDisplayPresets.createdAt },
    updatedAt: { label: 'Updated At', display: appDisplayPresets.updatedAt },
    password: { label: 'Password', input: { renderer: 'text', props: { type: 'password' } } },
    roleIds: {
      label: 'Roles',
      input: {
        renderer: 'checkbox-group',
        props: {
          source: { key: 'roles', operation: 'active-options', scope: { pageSize: 200 }, load: async (context) => (await loadRoleOptions(context)).data.filter((role) => role.active) },
          pick: 'id',
          view: 'name',
        },
      },
    },
  },
  list: {
    ...userRoutes.list,
    querySchema,
    load: api.collection('/users/list'),
    columns: {
      name: { sortable: true },
      email: { sortable: true },
      statusCode: { align: 'center' },
      createdAt: { class: 'min-w-max whitespace-nowrap' },
    },
  },
  create: {
    ...userRoutes.create,
    schema: createUserFormSchema,
    fields: ['name', 'email', 'password', 'roleIds'],
    submit: (body: z.output<typeof createUserFormSchema>) => api.call('POST', '/users/create', { body }),
  },
  detail: {
    ...userRoutes.detail,
    title: 'User Detail',
    load: loadDetail,
    fields: ['name', 'email', 'statusCode', 'createdAt', 'updatedAt'],
  },
  update: {
    ...userRoutes.update,
    schema: userUpdateFormSchema,
    fields: ['name', 'statusCode'],
    load: loadDetail,
    toDraft: ({ name, statusCode }) => ({ name, statusCode }),
    submit: (body: z.output<typeof userUpdateFormSchema>, { id }) => api.call('PATCH', '/users/update/{id}', { params: { path: { id } }, body }),
  },
})

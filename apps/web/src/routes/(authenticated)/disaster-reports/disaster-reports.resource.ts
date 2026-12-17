import { defineResource } from '@southneuhof/loom'
import { z } from 'zod/v4'
import { appDisplayPresets } from '@/configs/display-presets'
import { api, collectionQueryFields } from '@/framework/api'
import { disasterReportRoutes } from '@/framework/routeAccess'
import { reportFields, reportFormSchema, reportPayload } from './report-form'

const recordSchema = api.recordSchema('/disaster-reports/detail/{id}')
const loadDetail = api.record('/disaster-reports/detail/{id}')
const updateSchema = reportFormSchema.extend({ removeImage: z.boolean().optional() })

export const resource = defineResource({
  key: 'disaster-reports',
  identity: (record: z.output<typeof recordSchema>) => record.id,
  fields: {
    title: { label: 'Title' },
    description: { label: 'Description' },
    image: { label: 'Image' },
    categoryName: { label: 'Kategori Laporan' },
    location: {
      label: 'Lokasi',
      display: { renderer: 'location', read: ({ latitude, longitude }) => (latitude == null || longitude == null ? null : { lat: latitude, lng: longitude }) },
    },
    createdAt: { label: 'Submitted at', display: appDisplayPresets.createdAt },
  },
  list: {
    ...disasterReportRoutes.list,
    querySchema: z.object({ ...collectionQueryFields, sort: z.enum(['title', 'createdAt']).optional() }),
    load: api.collection('/disaster-reports/list'),
    columns: { title: { sortable: true }, categoryName: {}, createdAt: {} },
  },
  detail: {
    ...disasterReportRoutes.detail,
    load: loadDetail,
    fields: { title: {}, description: {}, categoryName: {}, location: {}, createdAt: {}, image: {} },
  },
  update: {
    ...disasterReportRoutes.update,
    schema: updateSchema,
    fields: { ...reportFields, removeImage: { renderer: 'checkbox', label: 'Remove saved image' } },
    load: loadDetail,
    toDraft: ({ title, description, categoryId, latitude, longitude }) => ({ title, description, categoryId, latitude, longitude, image: null }),
    submit: async (value, { id }) => api.call('PATCH', '/disaster-reports/update/{id}', { params: { path: { id } }, body: await reportPayload(value) }),
  },
  delete: {
    permission: api.permission('DELETE', '/disaster-reports/delete/{id}'),
    run: ({ id }) => api.call('DELETE', '/disaster-reports/delete/{id}', { params: { path: { id } } }),
  },
})

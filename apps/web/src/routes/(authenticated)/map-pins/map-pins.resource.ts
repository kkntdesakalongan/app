import { defineResource } from '@southneuhof/loom'
import { z } from 'zod/v4'
import { appDisplayPresets } from '@/configs/display-presets'
import { locationOperations } from '@/framework/adapters/location'
import { appInputPresets } from '@/configs/input-presets'
import { api, collectionQueryFields } from '@/framework/api'
import { mapPinRoutes } from '@/framework/routeAccess'

const recordSchema = api.recordSchema('/map-pins/detail/{id}')
const loadDetail = api.record('/map-pins/detail/{id}')
const body = api.bodySchema('POST', '/map-pins/create')
const formSchema = body
  .omit({ latitude: true, longitude: true })
  .extend({ position: z.object({ lat: body.shape.latitude, lng: body.shape.longitude }) })
  .transform(({ position, ...fields }) => ({ ...fields, latitude: position.lat, longitude: position.lng }))
const formFields = ['name', 'description', 'position']

export const resource = defineResource({
  key: 'map-pins',
  identity: (record: z.output<typeof recordSchema>) => record.id,
  fields: {
    name: { label: 'Name', input: appInputPresets.name },
    description: { label: 'Description', input: appInputPresets.description },
    position: { label: 'Map position', input: { renderer: 'location', props: { mapProvider: 'openstreetmap', operations: locationOperations } } },
    latitude: { label: 'Latitude' },
    longitude: { label: 'Longitude' },
    createdAt: { label: 'Created At', display: appDisplayPresets.createdAt },
  },
  list: {
    ...mapPinRoutes.list,
    querySchema: z.object({ ...collectionQueryFields, sort: z.enum(['name', 'createdAt']).optional() }),
    load: api.collection('/map-pins/list'),
    columns: { name: { sortable: true }, createdAt: {} },
  },
  create: {
    ...mapPinRoutes.create,
    schema: formSchema,
    fields: formFields,
    submit: (body) => api.call('POST', '/map-pins/create', { body }),
  },
  detail: {
    ...mapPinRoutes.detail,
    load: loadDetail,
    fields: ['name', 'description', 'latitude', 'longitude'],
  },
  update: {
    ...mapPinRoutes.update,
    schema: formSchema,
    fields: formFields,
    load: loadDetail,
    toDraft: ({ name, description, latitude, longitude }) => ({ name, description, position: { lat: latitude, lng: longitude } }),
    submit: (body, { id }) => api.call('PATCH', '/map-pins/update/{id}', { params: { path: { id } }, body }),
  },
  delete: {
    permission: api.permission('DELETE', '/map-pins/delete/{id}'),
    run: ({ id }) => api.call('DELETE', '/map-pins/delete/{id}', { params: { path: { id } } }),
  },
})

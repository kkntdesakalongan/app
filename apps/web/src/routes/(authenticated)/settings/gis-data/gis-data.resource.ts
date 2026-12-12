import { defineResource } from '@southneuhof/loom'
import { toast } from 'vue-sonner'
import { z } from 'zod/v4'
import GisSourceInput from '@/components/maps/GisSourceInput.vue'
import { gisLayers } from '@/components/maps/useGisLayers'
import { appDisplayPresets } from '@/configs/display-presets'
import { api } from '@/framework/api'
import { gisDataRoutes } from '@/framework/routeAccess'
import { uploadGisSource } from './gis-data.actions'

const recordSchema = api.recordSchema('/gis-data/detail/{id}')
const loadDetail = api.record('/gis-data/detail/{id}')
const uploadSchema = z.strictObject({ source: z.file('Pilih berkas sumber.') })

export const resource = defineResource({
  key: 'gis-data',
  identity: (record: z.output<typeof recordSchema>) => record.code,
  fields: {
    name: { label: 'Dataset' },
    layers: { label: 'Lapisan', display: { read: ({ layers }) => layers.map((id) => gisLayers.find((layer) => layer.id === id)?.label ?? id).join(', ') } },
    available: { label: 'Status', display: { read: ({ available }) => (available ? 'Tersedia' : 'Belum diunggah') } },
    filename: { label: 'Berkas' },
    featureCount: { label: 'Jumlah fitur' },
    updatedAt: { label: 'Diubah pada', display: appDisplayPresets.updatedAt },
  },
  list: {
    ...gisDataRoutes.list,
    load: api.collection('/gis-data/list'),
    columns: ['name', 'available', 'filename', 'updatedAt'],
  },
  detail: {
    ...gisDataRoutes.detail,
    load: loadDetail,
    fields: ['name', 'layers', 'available', 'filename', 'featureCount', 'updatedAt'],
  },
  update: {
    ...gisDataRoutes.update,
    schema: uploadSchema,
    fields: {
      source: ({ context }: { context: { code: string } }) => ({ renderer: GisSourceInput, label: 'Berkas sumber', props: { code: context.code } }),
    },
    load: loadDetail,
    toDraft: () => ({}),
    submit: async ({ source }, { id }) => {
      const saved = await uploadGisSource(id, source)
      if (saved.cleanupWarning) toast.warning(saved.cleanupWarning)
      return saved
    },
  },
})

import type { FormDraftSnapshot } from '@southneuhof/loom'
import { z } from 'zod/v4'
import { appInputPresets } from '@/configs/input-presets'
import { locationOperations } from '@/framework/adapters/location'
import { api } from '@/framework/api'

export const reportFormSchema = api.bodySchema('POST', '/public/disaster-reports/create').extend({
  image: z.file().nullish(),
})

export const reportFields = {
  title: appInputPresets.title,
  description: appInputPresets.description,
  categoryId: {
    renderer: 'select',
    label: 'Kategori Laporan',
    props: { placeholder: 'Pilih', resource: 'report-categories', load: api.collection('/public/report-categories'), pick: 'id', view: 'name' },
  },
  image: { renderer: 'image', props: { mode: 'file', maxSize: 5, disableInformation: true, helperMessage: 'Maks. 5 MB', accept: ['image/png', 'image/jpeg', 'image/webp'] } },
  location: {
    renderer: 'location',
    label: 'Lokasi',
    props: { mapProvider: 'openstreetmap', operations: locationOperations },
    binding: {
      keys: ['latitude', 'longitude'],
      read: ({ latitude, longitude }: FormDraftSnapshot<z.input<typeof reportFormSchema>>) => (latitude == null || longitude == null ? null : { lat: latitude, lng: longitude }),
      write: ({ lat, lng }: { lat: number; lng: number }) => ({ latitude: lat, longitude: lng }),
    },
  },
} as const

export async function reportPayload({ image, removeImage, ...fields }: z.output<typeof reportFormSchema> & { removeImage?: boolean }) {
  if (!image) return { ...fields, ...(removeImage ? { image: null } : {}) }
  const encoded = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => (typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Cannot read image.')))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(image)
  })
  return { ...fields, image: encoded }
}

import { onMounted, ref, shallowRef } from 'vue'
import { z } from 'zod/v4'
import { PMTiles } from 'pmtiles'
import { gisDatasets, gisFeatureCollectionSchema, isGisTileDataset } from '@southneuhof/api/src/routes/(authenticated)/gis-data/schema.ts'
import { apiUrl } from '@/framework/rpc'
import { readGisTileArchive, type GisOverlay } from './gisRasterTiles'
const recordSchema = z.object({ code: z.string(), name: z.string(), layers: z.array(z.string()), available: z.boolean() })
const layerLabels: Record<string, string> = {
  'batas-dusun': 'Batas Dusun',
  'penggunaan-lahan': 'Penggunaan Lahan',
  'estimasi-penduduk': 'Estimasi Penduduk',
}
export const gisLayers = gisDatasets.flatMap((dataset) => dataset.layers.map((id) => ({ id, label: layerLabels[id] ?? dataset.name, code: dataset.code })))
export function useGisLayers() {
  const available = ref<string[]>([])
  const selected = ref<string[]>([])
  const datasets = shallowRef<Record<string, GisOverlay>>({})
  const loading = ref(false)
  const error = ref('')
  const loadingCodes = ref<string[]>([])
  const pending = new Map<string, Promise<void>>()
  let selectDefault = true
  async function refresh() {
    loading.value = true
    error.value = ''
    try {
      const response = await fetch(new URL('public/gis-data', apiUrl))
      if (!response.ok) throw new Error('Daftar lapisan tidak dapat dimuat.')
      const payload: unknown = await response.json()
      const records = z.object({ data: z.array(recordSchema) }).parse(payload).data
      available.value = records.filter((record) => record.available).map((record) => record.code)
      if (selectDefault && available.value.includes('dusun-demografi')) {
        selectDefault = false
        await toggle('batas-dusun', 'dusun-demografi')
      }
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : 'Lapisan tidak dapat dimuat.'
    } finally {
      loading.value = false
    }
  }
  async function load(code: string) {
    if (datasets.value[code]) return
    const existing = pending.get(code)
    if (existing) return existing
    loadingCodes.value = [...loadingCodes.value, code]
    const request = (async () => {
      const url = new URL(`public/gis-data/${encodeURIComponent(code)}`, apiUrl)
      if (isGisTileDataset(code)) {
        const data = await readGisTileArchive(new PMTiles(`${url.href}/tiles`), code)
        datasets.value = { ...datasets.value, [code]: { kind: 'tiles', data } }
        return
      }
      const response = await fetch(url)
      if (!response.ok) throw new Error('Data lapisan tidak dapat dimuat. Coba lagi.')
      const data = gisFeatureCollectionSchema.parse(await response.json())
      datasets.value = { ...datasets.value, [code]: { kind: 'geojson', data } }
    })()
    pending.set(code, request)
    try {
      await request
    } finally {
      pending.delete(code)
      loadingCodes.value = loadingCodes.value.filter((value) => value !== code)
    }
  }
  async function toggle(id: string, code: string) {
    if (selected.value.includes(id)) {
      selected.value = selected.value.filter((value) => value !== id)
      return
    }
    selected.value = [...selected.value, id]
    error.value = ''
    try {
      if (!datasets.value[code]) await load(code)
    } catch (cause) {
      selected.value = selected.value.filter((value) => !gisLayers.some((layer) => layer.id === value && layer.code === code))
      error.value = cause instanceof Error ? cause.message : 'Lapisan tidak dapat dimuat.'
    }
  }
  onMounted(refresh)
  return { available, selected, datasets, loading, loadingCodes, error, refresh, load, toggle }
}

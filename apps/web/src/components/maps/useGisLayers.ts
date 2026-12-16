import { onMounted, ref, shallowReactive } from 'vue'
import { PMTiles } from 'pmtiles'
import { gisDatasets, gisFeatureCollectionSchema, isGisTileDataset, type GisDatasetCode } from '@kalongan/gis'
import { api, apiUrl } from '@/framework/api'
import { readGisTileArchive, type GisOverlay } from './gisRasterTiles'
const loadDatasets = api.collection('/public/gis-data')
const layerLabels: Record<string, string> = {
  'batas-dusun': 'Batas Dusun',
  pertanian: 'Pertanian',
  perkebunan: 'Perkebunan',
  'penggunaan-lahan': 'Penggunaan Lahan',
  'estimasi-penduduk': 'Estimasi Penduduk',
}
export const gisLayers = gisDatasets.flatMap((dataset) => dataset.layers.map((id) => ({ id, label: layerLabels[id] ?? dataset.name, code: dataset.code })))
const defaultLayers = [
  { id: 'batas-dusun', code: 'dusun-demografi' },
  { id: 'bahaya-longsor', code: 'bahaya-longsor' },
  { id: 'jalur-evakuasi', code: 'jalur-evakuasi' },
] satisfies readonly { id: (typeof gisLayers)[number]['id']; code: GisDatasetCode }[]
export function useGisLayers() {
  const available = ref<string[]>([])
  const selected = ref<string[]>([])
  const datasets = shallowReactive<Record<string, GisOverlay>>({})
  const loading = ref(false)
  const error = ref('')
  const loadingCodes = ref<string[]>([])
  const pending = new Map<string, Promise<void>>()
  let selectDefault = true
  async function refresh() {
    loading.value = true
    error.value = ''
    try {
      const { data: records } = await loadDatasets()
      available.value = records.filter((record) => record.available).map((record) => record.code)
      if (selectDefault) {
        const defaults = defaultLayers.filter(({ code }) => available.value.includes(code))
        if (defaults.length) {
          selectDefault = false
          await Promise.all(defaults.map(({ id, code }) => toggle(id, code)))
        }
      }
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : 'Lapisan tidak dapat dimuat.'
    } finally {
      loading.value = false
    }
  }
  async function load(code: GisDatasetCode) {
    if (datasets[code]) return
    const existing = pending.get(code)
    if (existing) return existing
    loadingCodes.value = [...loadingCodes.value, code]
    const request = (async () => {
      if (isGisTileDataset(code)) {
        const url = new URL(`public/gis-data/${code}/tiles`, apiUrl)
        const data = await readGisTileArchive(new PMTiles(url.href), code)
        datasets[code] = { kind: 'tiles', data }
        return
      }
      const response = await api.call('GET', '/public/gis-data/{code}', { params: { path: { code } } })
      const data = gisFeatureCollectionSchema.parse(response)
      datasets[code] = { kind: 'geojson', data }
    })()
    pending.set(code, request)
    try {
      await request
    } finally {
      pending.delete(code)
      loadingCodes.value = loadingCodes.value.filter((value) => value !== code)
    }
  }
  async function toggle(id: string, code: GisDatasetCode) {
    if (selected.value.includes(id)) {
      selected.value = selected.value.filter((value) => value !== id)
      return
    }
    selected.value = [...selected.value, id]
    error.value = ''
    try {
      if (!datasets[code]) await load(code)
    } catch (cause) {
      selected.value = selected.value.filter((value) => !gisLayers.some((layer) => layer.id === value && layer.code === code))
      error.value = cause instanceof Error ? cause.message : 'Lapisan tidak dapat dimuat.'
    }
  }
  onMounted(refresh)
  return { available, selected, datasets, loading, loadingCodes, error, refresh, load, toggle }
}

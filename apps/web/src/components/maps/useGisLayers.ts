import { onMounted, ref, shallowReactive } from 'vue'
import { PMTiles } from 'pmtiles'
import type { RemixIconName } from '@southneuhof/loom'
import { gisDatasets, gisFeatureCollectionSchema, isGisTileDataset, type GisDatasetCode } from '@kalongan/gis'
import { api, apiUrl } from '@/framework/api'
import { readGisTileArchive, type GisOverlay } from './gisRasterTiles'

const loadDatasets = api.collection('/public/gis-data')
const layerLabels: Record<string, string> = {
  'batas-dusun': 'Batas Dusun',
  'rute-longsor-tes': 'Rute Titik Longsor ke TES',
  'rute-tes-tea': 'Rute TES ke TEA',
  'titik-evakuasi-sementara': 'Titik Evakuasi Sementara (TES)',
  'titik-evakuasi-akhir': 'Titik Evakuasi Akhir (TEA)',
  'rambu-jalur-evakuasi': 'Rambu Evakuasi',
  'jaringan-jalan': 'Jalan',
  'fasilitas-pendidikan': 'Pendidikan',
  'fasilitas-kesehatan': 'Kesehatan',
  pertanian: 'Pertanian',
  perkebunan: 'Perkebunan',
  'penggunaan-lahan': 'Penggunaan Lahan',
  'estimasi-penduduk': 'Estimasi Penduduk',
}
export const gisLayers = gisDatasets.flatMap((dataset) => dataset.layers.map((id) => ({ id, label: layerLabels[id] ?? dataset.name, code: dataset.code })))

export const gisLayerGroups = {
  'batas-wilayah': { label: 'Batas Wilayah', icon: 'map-2', layerIds: ['batas-dusun'] },
  bahaya: { label: 'Bahaya', icon: 'alert', layerIds: ['bahaya-longsor'] },
  'jalur-evakuasi': {
    label: 'Jalur Evakuasi',
    icon: 'route',
    layerIds: ['titik-longsor', 'titik-evakuasi-sementara', 'titik-evakuasi-akhir', 'rambu-peringatan', 'rambu-jalur-evakuasi', 'rute-tes-tea', 'rute-longsor-tes', 'jaringan-jalan'],
  },
  kerentanan: {
    label: 'Kerentanan',
    icon: 'shield-flash',
    layerIds: ['kerentanan-fisik', 'kerentanan-lingkungan', 'kerentanan-sosial', 'kerentanan-ekonomi'],
  },
  risiko: { label: 'Risiko', icon: 'alarm-warning', layerIds: ['risiko-longsor'] },
  'tanah-musnah': { label: 'Tanah Musnah', icon: 'landscape', layerIds: ['area-longsor', 'area-terdampak', 'persil-tanah'] },
  'fasilitas-umum': {
    label: 'Fasilitas Umum',
    icon: 'building-2',
    layerIds: ['jaringan-jalan', 'fasilitas-pendidikan', 'fasilitas-kesehatan'],
  },
  tematik: {
    label: 'Tematik',
    icon: 'heart-pulse',
    layerIds: ['dusun-demografi', 'dusun-komoditas', 'dusun-pertanian', 'pertanian', 'perkebunan', 'posyandu', 'puskesmas', 'umkm'],
  },
} satisfies Record<string, { label: string; icon: RemixIconName; layerIds: (typeof gisLayers)[number]['id'][] }>

export const pickerLayerIds = new Set<string>(Object.values(gisLayerGroups).flatMap((group) => group.layerIds))

const defaultLayers = [
  { id: 'batas-dusun', code: 'dusun-demografi' },
  { id: 'bahaya-longsor', code: 'bahaya-longsor' },
  { id: 'rute-longsor-tes', code: 'jalur-evakuasi' },
  { id: 'rute-tes-tea', code: 'jalur-evakuasi' },
  { id: 'titik-evakuasi-sementara', code: 'jalur-evakuasi' },
  { id: 'titik-evakuasi-akhir', code: 'jalur-evakuasi' },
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

import { onMounted, ref, shallowRef } from 'vue'
import { z } from 'zod/v4'
import { PMTiles } from 'pmtiles'
import { gisFeatureCollectionSchema, isGisTileDataset } from '@southneuhof/api/src/routes/(authenticated)/gis-data/schema.ts'
import { apiUrl } from '@/framework/rpc'
import { gisLayers } from './gisCatalog'
import { readGisTileArchive, type GisOverlay } from './gisRasterTiles'

const recordSchema = z.object({ code: z.string(), name: z.string(), layers: z.array(z.string()), available: z.boolean() })

export function useGisLayers() {
  const available = ref<string[]>([])
  const selected = ref<string[]>([])
  const datasets = shallowRef<Record<string, GisOverlay>>({})
  const ready = ref(false)
  const loading = ref(false)
  const error = ref('')
  const loadingCodes = ref<string[]>([])
  const pending = new Map<string, Promise<void>>()

  async function refresh() {
    loading.value = true
    error.value = ''
    try {
      const response = await fetch(new URL('public/gis-data', apiUrl))
      if (!response.ok) throw new Error('Daftar lapisan tidak dapat dimuat.')
      const payload: unknown = await response.json()
      const records = z.object({ data: z.array(recordSchema) }).parse(payload).data
      available.value = records.filter((record) => record.available).map((record) => record.code)
      ready.value = true
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : 'Lapisan tidak dapat dimuat.'
    } finally {
      loading.value = false
    }
  }

  async function load(code: string) {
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

  async function setLayersActive(entries: readonly { id: string; code: string }[], active: boolean) {
    if (!entries.length) return
    const targetIds = new Set(entries.map((entry) => entry.id))
    if (!active) {
      selected.value = selected.value.filter((id) => !targetIds.has(id))
      return
    }
    const nextSelected = [...selected.value]
    for (const id of targetIds) {
      if (!nextSelected.includes(id)) nextSelected.push(id)
    }
    selected.value = nextSelected
    error.value = ''
    const codesToLoad = [...new Set(entries.map((entry) => entry.code))].filter((code) => !datasets.value[code])
    if (!codesToLoad.length) return
    const results = await Promise.allSettled(codesToLoad.map((code) => load(code)))
    const failedCodes = new Set<string>()
    let firstError: unknown
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        failedCodes.add(codesToLoad[index]!)
        firstError ??= result.reason
      }
    })
    if (failedCodes.size) {
      selected.value = selected.value.filter((value) => !gisLayers.some((layer) => layer.id === value && failedCodes.has(layer.code)))
      error.value = firstError instanceof Error ? firstError.message : 'Lapisan tidak dapat dimuat.'
    }
  }

  async function toggle(id: string, code: string) {
    await setLayersActive([{ id, code }], !selected.value.includes(id))
  }

  function clearAll() {
    selected.value = []
  }

  onMounted(refresh)
  return { available, selected, datasets, ready, loading, loadingCodes, error, refresh, toggle, setLayersActive, clearAll }
}

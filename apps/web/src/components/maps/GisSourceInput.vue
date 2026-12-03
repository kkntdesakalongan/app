<script setup lang="ts">
import { computed } from 'vue'
import { FileSource, PMTiles } from 'pmtiles'
import FileInput from '@southneuhof/loom/components/inputs/FileInput.vue'
import { evacuationSupportingDatasets, gisCodeSchema, isGisTileDataset, isProgeoDataset, vulnerabilityDatasets } from '@southneuhof/api/src/routes/(authenticated)/gis-data/schema.ts'
import { convertGisFile } from './gisConversion'
import GisPreview from './GisPreview.vue'
import { readGisTileArchive, type GisOverlay } from './gisRasterTiles'
const props = defineProps<{ code: string; disabled?: boolean; label?: string; error?: string }>()
const evacuationCode = 'jalur-evakuasi'
const tiled = computed(() => isGisTileDataset(props.code))
const formats = computed(() => {
  if (tiled.value) return ['.pmtiles']
  const geojson = ['.json', '.geojson']
  if (isProgeoDataset(props.code)) return geojson
  if (props.code === evacuationCode || evacuationSupportingDatasets.some(({ code }) => code === props.code)) return ['.gpkg', ...geojson]
  if (vulnerabilityDatasets.some(({ code }) => code === props.code)) return ['.zip', ...geojson]
  return ['.gpkg', '.zip', ...geojson]
})
const model = defineModel<File | null>()
const previews = new WeakMap<File, GisOverlay>()
const preview = computed(() => (model.value ? previews.get(model.value) : undefined))
const featureCount = computed(() => {
  const overlay = preview.value
  return overlay?.kind === 'tiles' ? overlay.data.metadata.source_features : overlay?.data.features.length
})
async function transform(file: File, context: { signal: AbortSignal }) {
  if (tiled.value) {
    const data = await readGisTileArchive(new PMTiles(new FileSource(file)), props.code)
    if (context.signal.aborted) throw new DOMException('Dibatalkan', 'AbortError')
    previews.set(file, { kind: 'tiles', data })
    return file
  }
  const data = await convertGisFile(file, gisCodeSchema.parse(props.code), context.signal)
  if (context.signal.aborted) throw new DOMException('Dibatalkan', 'AbortError')
  const filename = file.name.toLowerCase().endsWith('.geojson') ? file.name : `${file.name}.geojson`
  const processed = new File([JSON.stringify(data)], filename, { type: 'application/geo+json' })
  previews.set(processed, { kind: 'geojson', data })
  return processed
}
</script>
<template>
  <div class="flex flex-col gap-3">
    <FileInput v-model="model" mode="file" :disabled="disabled" :error="error" :accept="formats" :max-size="25" :transform="transform" />
    <p v-if="tiled" class="text-sm text-on-surface-variant">Pilih arsip PMTiles yang telah disiapkan. Periksa pratinjau sebelum menyimpan.</p>
    <p v-else class="text-sm text-on-surface-variant">
      Konversi berlangsung di perangkat ini. Hanya hasil konversi yang disimpan.
      {{ code === evacuationCode ? 'Periksa posisi rute serta titik TES dan TEA sebelum menyimpan.' : 'Periksa posisi fitur sebelum menyimpan.' }}
    </p>
    <template v-if="preview"
      ><p class="text-sm">{{ featureCount?.toLocaleString('id-ID') }} {{ tiled ? 'fitur sumber' : 'fitur' }} siap disimpan.</p>
      <GisPreview :overlay="preview" :code="code"
    /></template>
  </div>
</template>

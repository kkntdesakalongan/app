<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, toRaw, watch } from 'vue'
import { useRoute } from 'vue-router'
import { FileSource, PMTiles } from 'pmtiles'
import { gisCodeSchema, isGisTileDataset, type GisDatasetCode } from '@kalongan/gis'
import { FormView } from '@southneuhof/loom'
import { Card } from '@southneuhof/loom-m3-vue'
import GisPreview from '@/components/maps/GisPreview.vue'
import { openGisFileSession, type GisConversionSelection, type GisFileSession, type GisInspection } from '@/components/maps/gisConversion'
import { readGisTileArchive, type GisOverlay } from '@/components/maps/gisRasterTiles'
import { extractGisSelection, resource, type GisUploadContext, type GisUploadInput } from '../gis-data.resource'

const route = useRoute('settings-gis-data-edit')
const code = computed(() => gisCodeSchema.parse(route.params.code) as GisDatasetCode)
const formView = ref<{ draft?: Partial<Record<keyof GisUploadInput, unknown>> } | null>(null)
const sessions = new WeakMap<File, GisFileSession>()
const tilePreviews = new WeakMap<File, GisOverlay>()
const inspectionVersion = ref(0)
const activeSession = shallowRef<GisFileSession>()
const preview = shallowRef<GisOverlay>()
const previewError = ref('')
let previewController: AbortController | undefined

function closeActiveSession() {
  activeSession.value?.close()
  activeSession.value = undefined
}

async function inspectFile(file: File, { signal }: { signal: AbortSignal }) {
  const rawFile = toRaw(file)
  previewController?.abort()
  preview.value = undefined
  previewError.value = ''
  closeActiveSession()
  if (isGisTileDataset(code.value)) {
    const data = await readGisTileArchive(new PMTiles(new FileSource(rawFile)), code.value)
    if (signal.aborted) throw new DOMException('Dibatalkan', 'AbortError')
    tilePreviews.set(rawFile, { kind: 'tiles', data })
    preview.value = { kind: 'tiles', data }
    inspectionVersion.value += 1
    return rawFile
  }
  const session = await openGisFileSession(rawFile, code.value, signal)
  if (signal.aborted) {
    session.close()
    throw new DOMException('Dibatalkan', 'AbortError')
  }
  sessions.set(rawFile, session)
  activeSession.value = session
  inspectionVersion.value += 1
  return rawFile
}

function getInspection(file: File | null | undefined): GisInspection | undefined {
  void inspectionVersion.value
  return file ? sessions.get(toRaw(file))?.inspection : undefined
}

async function buildCollection(file: File, selection: GisConversionSelection) {
  const session = sessions.get(toRaw(file))
  if (!session) throw new Error('Berkas sumber belum dimuat.')
  return session.build(selection)
}

const uploadContext = computed<GisUploadContext>(() => ({
  code: code.value,
  inspectFile,
  getInspection,
  buildCollection,
}))

const previewFeatureCount = computed(() => {
  const overlay = preview.value
  return overlay?.kind === 'tiles' ? overlay.data.metadata.source_features : overlay?.data.features.length
})

watch(
  () => {
    void inspectionVersion.value
    const draft = formView.value?.draft
    if (!draft) return null
    const source = draft.source ? toRaw(draft.source) : null
    return {
      source: source instanceof File ? source : null,
      layer: draft.layer,
      evacuationLongsorTes: draft.evacuationLongsorTes,
      evacuationTesTea: draft.evacuationTesTea,
      evacuationTes: draft.evacuationTes,
      evacuationTea: draft.evacuationTea,
      col0: draft.col0,
      col1: draft.col1,
      col2: draft.col2,
      col3: draft.col3,
      col4: draft.col4,
      col5: draft.col5,
      col6: draft.col6,
      col7: draft.col7,
      col8: draft.col8,
      col9: draft.col9,
      col10: draft.col10,
      col11: draft.col11,
      col12: draft.col12,
    }
  },
  async (state) => {
    previewController?.abort()
    previewError.value = ''
    if (!state?.source) {
      preview.value = undefined
      return
    }
    if (isGisTileDataset(code.value)) {
      preview.value = tilePreviews.get(toRaw(state.source))
      return
    }
    const session = sessions.get(toRaw(state.source))
    if (!session) {
      preview.value = undefined
      return
    }
    const controller = new AbortController()
    previewController = controller
    const selection = extractGisSelection(code.value, state, session.inspection)
    try {
      const data = await session.build(selection, controller.signal)
      if (!controller.signal.aborted) {
        preview.value = { kind: 'geojson', data }
        previewError.value = ''
      }
    } catch (error) {
      if (controller.signal.aborted) return
      preview.value = undefined
      previewError.value = error instanceof Error ? error.message : 'Pratinjau tidak dapat ditampilkan.'
    }
  },
  { deep: true }
)

onBeforeUnmount(() => {
  previewController?.abort()
  closeActiveSession()
})
</script>

<template>
  <div class="flex flex-col gap-2">
    <FormView ref="formView" :resource="resource" mode="edit" :id="route.params.code" :context="uploadContext" title="Unggah Data GIS" />
    <Card v-if="preview || previewError" variant="outlined" class="bg-surface-container gap-3 p-4">
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-sm font-semibold text-on-surface">Pratinjau peta</h2>
        <p v-if="previewFeatureCount !== undefined" class="text-sm text-on-surface-variant">
          {{ previewFeatureCount.toLocaleString('id-ID') }} {{ isGisTileDataset(code) ? 'fitur sumber' : 'fitur' }}
        </p>
      </div>
      <p v-if="previewError" role="alert" class="text-sm text-error">{{ previewError }}</p>
      <GisPreview v-else-if="preview" :overlay="preview" :code="code" />
    </Card>
  </div>
</template>

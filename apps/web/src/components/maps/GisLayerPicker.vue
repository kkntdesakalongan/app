<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue'
import { Button, CircularProgress, IconButton } from '@southneuhof/loom-m3-vue'
import { Icon, type RemixIconName } from '@southneuhof/loom'
import type { GisDatasetCode } from '@kalongan/gis'
import { gisLayers } from './useGisLayers'

const props = defineProps<{ available: string[]; selected: string[]; loading: boolean; loadingCodes: string[]; error: string }>()
defineEmits<{ toggle: [id: string, code: GisDatasetCode]; retry: [] }>()

const groups = {
  'batas-wilayah': { label: 'Batas Wilayah', icon: 'map-2', layerIds: ['batas-administrasi', 'batas-dusun'] },
  bahaya: { label: 'Bahaya', icon: 'alert', layerIds: ['bahaya-longsor', 'bahaya', 'intersection'] },
  kapasitas: { label: 'Kapasitas', icon: 'shield-check', layerIds: ['kapasitas'] },
  risiko: { label: 'Risiko', icon: 'alarm-warning', layerIds: ['risiko-longsor'] },
  keterpaparan: { label: 'Keterpaparan', icon: 'community', layerIds: ['penggunaan-lahan', 'estimasi-penduduk'] },
  kerentanan: {
    label: 'Kerentanan',
    icon: 'shield-flash',
    layerIds: ['kerentanan-fisik', 'fasilitas-kesehatan', 'fasilitas-umum', 'fasilitas-pendidikan', 'rumah', 'kerentanan-lingkungan', 'kelas-hutan', 'kelas-semak'],
  },
  'jalur-evakuasi': {
    label: 'Jalur Evakuasi',
    icon: 'route',
    layerIds: ['jalur-evakuasi', 'rambu-jalur-evakuasi', 'rambu-peringatan', 'titik-longsor', 'jaringan-jalan', 'masjid'],
  },
  'tanah-musnah': { label: 'Tanah Musnah', icon: 'landscape', layerIds: ['area-longsor', 'area-terdampak', 'persil-tanah'] },
  progeo: { label: 'Progeo', icon: 'heart-pulse', layerIds: ['dusun-demografi', 'dusun-komoditas', 'pertanian', 'perkebunan', 'posyandu', 'puskesmas'] },
} satisfies Record<string, { label: string; icon: RemixIconName; layerIds: (typeof gisLayers)[number]['id'][] }>

const layersById = new Map(gisLayers.map((layer) => [layer.id, layer]))
const activeGroupKey = ref<keyof typeof groups | null>(null)
const activeGroup = computed(() => (activeGroupKey.value === null ? null : groups[activeGroupKey.value]))
const groupLayers = computed(() => activeGroup.value?.layerIds.map((id) => layersById.get(id)).filter((layer) => layer !== undefined) ?? [])
const activeCounts = computed(() => {
  const selected = new Set(props.selected)
  return new Map(Object.entries(groups).map(([key, group]) => [key, group.layerIds.filter((id) => selected.has(id)).length]))
})
const view = ref<HTMLElement>()
const headingId = useId()

async function showGroup(group: keyof typeof groups | null) {
  const previousGroup = activeGroupKey.value
  activeGroupKey.value = group
  await nextTick()
  if (activeGroupKey.value !== group) return
  const selector = group === null ? `[data-layer-group="${previousGroup}"]` : '[data-layer-group-back]'
  view.value?.querySelector<HTMLElement>(selector)?.focus()
}

function makeInert(element: Element) {
  element.setAttribute('inert', '')
}
</script>

<template>
  <div class="grid gap-1">
    <p v-if="error" role="alert" class="text-sm text-error">{{ error }} <Button type="button" variant="text" @click="$emit('retry')">Coba lagi</Button></p>
    <p v-else-if="loading" role="status" class="px-2 text-sm text-on-surface-variant">Memuat lapisan…</p>

    <div ref="view" class="relative">
      <Transition name="gis-layer-view" @before-leave="makeInert">
        <div v-if="!activeGroup" class="gis-layer-grid grid grid-cols-3 gap-2">
          <Button
            v-for="(group, key) in groups"
            :key="key"
            type="button"
            variant="text"
            v-bind="{ 'data-layer-group': key, 'aria-description': activeCounts.get(key) ? `${activeCounts.get(key)} lapisan aktif` : undefined }"
            class="h-auto min-h-[4.5rem] min-w-0 whitespace-normal rounded-xl bg-surface-container-high px-1.5 py-2 text-xs leading-4 text-on-surface focus-visible:outline-offset-[-2px] [&>span]:min-w-0"
            @click="showGroup(key)"
          >
            <span class="grid min-w-0 justify-items-center gap-1">
              <span aria-hidden="true" class="relative inline-flex">
                <Icon :name="group.icon" size="3xl" class="text-primary" />
                <span
                  v-if="activeCounts.get(key)"
                  class="absolute -right-2 -top-1 min-w-4 rounded-full bg-on-secondary-container px-1 text-[10px] font-semibold leading-4 text-secondary-container tabular-nums"
                >
                  {{ activeCounts.get(key) }}
                </span>
              </span>
              <span class="min-w-0 break-words">{{ group.label }}</span>
            </span>
          </Button>
        </div>
        <div v-else class="gis-layer-list">
          <div class="sticky top-0 z-10 flex items-center gap-1 bg-surface-container">
            <IconButton
              type="button"
              variant="standard"
              ariaLabel="Kembali ke grup lapisan"
              v-bind="{ 'aria-describedby': headingId, 'data-layer-group-back': '' }"
              class="focus-visible:outline-offset-[-2px]"
              @click="showGroup(null)"
            >
              <span aria-hidden="true"><Icon name="arrow-left" size="2xl" /></span>
            </IconButton>
            <h2 :id="headingId" class="min-w-0 break-words text-sm font-medium">{{ activeGroup.label }}</h2>
          </div>
          <div role="group" :aria-labelledby="headingId" class="grid gap-1">
            <Button
              v-for="layer in groupLayers"
              :key="layer.id"
              type="button"
              toggle
              :selected="selected.includes(layer.id)"
              :disabled="loading || !available.includes(layer.code)"
              :variant="selected.includes(layer.id) ? 'tonal' : 'text'"
              class="h-auto min-h-10 w-full scroll-mt-10 justify-start whitespace-normal px-2 focus-visible:outline-offset-[-2px] disabled:bg-transparent disabled:text-on-surface-variant [&>span:nth-child(2)]:min-w-0 [&>span:nth-child(2)]:flex-1"
              v-bind="{ role: 'checkbox', 'aria-checked': selected.includes(layer.id) }"
              @update:selected="$emit('toggle', layer.id, layer.code)"
            >
              <template #leading>
                <span aria-hidden="true"><Icon :name="selected.includes(layer.id) ? 'checkbox' : 'checkbox-blank'" size="lg" /></span>
              </template>
              <span class="flex min-w-0 flex-1 items-center justify-between gap-2 text-left">
                <span class="min-w-0 break-words">
                  {{ layer.label }}
                  <span v-if="!loading && !available.includes(layer.code)" class="block text-xs">Belum diunggah</span>
                </span>
                <span v-if="loadingCodes.includes(layer.code) && selected.includes(layer.id)" role="status" :aria-label="`Memuat ${layer.label}`">
                  <CircularProgress :size="16" />
                </span>
              </span>
            </Button>
          </div>
        </div>
      </Transition>
    </div>
  </div>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .gis-layer-view-enter-active,
  .gis-layer-view-leave-active {
    transform-origin: center top;
    transition:
      opacity 190ms ease,
      filter 190ms ease,
      transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .gis-layer-view-leave-active {
    position: absolute;
    inset: 0 0 auto;
    pointer-events: none;
  }
  .gis-layer-view-enter-from,
  .gis-layer-view-leave-to {
    opacity: 0;
    filter: blur(3px);
  }
  .gis-layer-grid.gis-layer-view-enter-from,
  .gis-layer-grid.gis-layer-view-leave-to {
    transform: scale(0.96);
  }
  .gis-layer-list.gis-layer-view-enter-from,
  .gis-layer-list.gis-layer-view-leave-to {
    transform: scale(1.025);
  }
}
@media (prefers-reduced-motion: reduce) {
  .gis-layer-view-leave-active {
    display: none;
  }
}
</style>

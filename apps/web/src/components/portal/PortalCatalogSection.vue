<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import Button from '@southneuhof/loom/components/base/Button.vue'
import Card from '@southneuhof/loom/components/base/Card.vue'
import Chip from '@southneuhof/loom/components/base/Chip.vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import SearchBox from '@southneuhof/loom/components/inputs/SearchBox.vue'
import { collectGroupLayers, filterGisCatalog, type GisFilteredGroup, type GisFilteredSubgroup, type GisLayerDefinition } from '@/components/maps/gisCatalog'
import { gisLayerPreviewPresentation } from '@/components/maps/gisStyles'

export interface PublicGisRecordMeta {
  readonly code: string
  readonly filename?: string | null
  readonly featureCount?: number | null
  readonly updatedAt?: string | null
  readonly available: boolean
}

const props = defineProps<{
  availableCodes: readonly string[]
  recordsByCode: Readonly<Record<string, PublicGisRecordMeta>>
  loading: boolean
  ready: boolean
  error: string
}>()

const emit = defineEmits<{
  retry: []
}>()

const query = ref('')
const numberFormatter = new Intl.NumberFormat('id-ID')

const filteredGroups = computed(() => filterGisCatalog(query.value))
const availableSet = computed(() => new Set(props.availableCodes))

function flattenLayers(group: GisFilteredGroup): GisLayerDefinition[] {
  const fromSubgroups = (subgroups: readonly GisFilteredSubgroup[]): GisLayerDefinition[] => subgroups.flatMap((subgroup) => [...subgroup.layers, ...fromSubgroups(subgroup.subgroups)])
  return [...group.layers, ...fromSubgroups(group.subgroups)]
}

function flattenPlaceholders(group: GisFilteredGroup) {
  const fromSubgroups = (subgroups: readonly GisFilteredSubgroup[]): GisFilteredGroup['placeholders'][number][] =>
    subgroups.flatMap((subgroup) => [...subgroup.placeholders, ...fromSubgroups(subgroup.subgroups)])
  return [...group.placeholders, ...fromSubgroups(group.subgroups)]
}

function groupAvailability(group: GisFilteredGroup) {
  const layers = collectGroupLayers(group)
  const availableCount = layers.filter((layer) => availableSet.value.has(layer.code)).length
  return { availableCount, totalCount: layers.length }
}

function isLayerAvailable(layer: GisLayerDefinition): boolean {
  return availableSet.value.has(layer.code)
}

function layerFeatureText(layer: GisLayerDefinition): string | null {
  const count = props.recordsByCode[layer.code]?.featureCount
  if (typeof count !== 'number' || count <= 0) return null
  return `${numberFormatter.format(count)} fitur`
}
</script>

<template>
  <section id="katalog-gis" aria-labelledby="katalog-gis-heading" class="scroll-mt-20 space-y-5">
    <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="space-y-1.5">
        <h2 id="katalog-gis-heading" class="text-xl font-bold tracking-tight text-on-surface sm:text-2xl">Katalog Layer GIS</h2>
        <p class="max-w-2xl text-sm text-on-surface-variant">Daftar kelompok dataset geospasial Desa Kalongan beserta status ketersediaan berkas dari layanan publik.</p>
      </div>
      <div class="relative w-full sm:max-w-xs">
        <SearchBox
          v-model="query"
          :debounced="false"
          placeholder="Cari nama layer atau grup…"
          v-bind="{ type: 'search', autocomplete: 'off', 'aria-label': 'Cari layer dalam katalog GIS' }"
          class="!rounded-xl bg-surface-container text-sm text-on-surface"
        />
      </div>
    </div>

    <div v-if="error" role="alert" class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-error/30 bg-error-container/60 px-4 py-3 text-sm text-on-error-container">
      <span>{{ error }}</span>
      <Button type="button" variant="tonal" color="error" class="h-9 px-3 text-xs" @click="emit('retry')">
        <template #icon><Icon name="refresh" size="base" /></template>
        Muat ulang katalog
      </Button>
    </div>

    <Card v-if="!filteredGroups.length" variant="outlined" color="surfaceContainerLow" class="items-center py-8 text-center">
      <p class="text-sm text-on-surface-variant">Tidak ada layer GIS yang cocok dengan "{{ query.trim() }}".</p>
      <Button type="button" variant="tonal" class="h-9 px-4 text-xs" @click="query = ''">Reset pencarian</Button>
    </Card>

    <div v-else class="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card v-for="group in filteredGroups" :key="group.id" variant="outlined" color="surfaceContainerLow" class="gap-4 p-5">
        <div class="flex flex-wrap items-start justify-between gap-3 border-b border-outline-variant/60 pb-3.5">
          <div class="flex min-w-0 items-start gap-3">
            <span class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary-container text-on-secondary-container" aria-hidden="true">
              <Icon :name="group.icon" size="xl" />
            </span>
            <div class="min-w-0">
              <h3 class="text-base font-semibold text-on-surface">{{ group.title }}</h3>
              <p class="text-xs text-on-surface-variant">{{ group.drivePath }}</p>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <Chip v-if="ready" :color="groupAvailability(group).availableCount > 0 ? 'success' : 'neutral'" variant="tonal" class="text-xs font-medium tabular-nums">
              {{ groupAvailability(group).availableCount }}/{{ groupAvailability(group).totalCount }} tersedia
            </Chip>
            <Chip v-else-if="loading" color="neutral" variant="tonal" class="text-xs font-medium">Memuat…</Chip>
            <Chip v-else color="neutral" variant="tonal" class="text-xs font-medium">Status belum tersedia</Chip>

            <RouterLink :to="{ path: '/map', query: { preset: group.id } }" custom v-slot="{ href, navigate }">
              <Button variant="tonal" :href="href" class="h-8 min-w-0 px-3 text-xs" @click="navigate">
                Buka Grup
                <template #trailing-icon><Icon name="arrow-right" size="sm" /></template>
              </Button>
            </RouterLink>
          </div>
        </div>

        <p class="text-xs leading-relaxed text-on-surface-variant">{{ group.description }}</p>

        <ul class="divide-y divide-outline-variant/50 rounded-xl border border-outline-variant/60 bg-surface-container-lowest">
          <li v-for="layer in flattenLayers(group)" :key="layer.id" class="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs">
            <div class="flex min-w-0 items-center gap-2.5">
              <span v-if="gisLayerPreviewPresentation(layer.id).kind === 'raster'" aria-hidden="true" class="grid size-3.5 shrink-0 grid-cols-2 overflow-hidden rounded-sm border border-outline/40">
                <span v-for="(color, index) in gisLayerPreviewPresentation(layer.id).colors" :key="index" :style="{ backgroundColor: color }" />
              </span>
              <span v-else aria-hidden="true" class="shrink-0" :class="gisLayerPreviewPresentation(layer.id).className" :style="gisLayerPreviewPresentation(layer.id).style" />
              <div class="min-w-0">
                <span class="block truncate font-medium text-on-surface">{{ layer.label }}</span>
                <span class="block text-[11px] text-on-surface-variant">
                  {{ layer.kind === 'raster' ? 'Raster PMTiles' : 'Vektor GeoJSON' }}
                  <template v-if="layer.subgroupTitle"> · {{ layer.subgroupTitle }}</template>
                  <template v-if="layerFeatureText(layer)"> · {{ layerFeatureText(layer) }}</template>
                </span>
              </div>
            </div>

            <div class="flex shrink-0 items-center gap-2">
              <template v-if="ready">
                <RouterLink v-if="isLayerAvailable(layer)" :to="{ path: '/map', query: { layers: layer.id } }" custom v-slot="{ href, navigate }">
                  <Button variant="text" :href="href" class="h-7 min-w-0 px-2 text-xs" @click="navigate"> Lihat di Peta </Button>
                </RouterLink>
                <span v-else class="rounded-full bg-surface-container-high px-2 py-0.5 text-[11px] font-medium text-on-surface-variant"> Belum diunggah </span>
              </template>
              <span v-else-if="loading" class="rounded-full bg-surface-container-high px-2 py-0.5 text-[11px] text-on-surface-variant"> Memeriksa… </span>
              <span v-else class="rounded-full bg-surface-container-high px-2 py-0.5 text-[11px] text-on-surface-variant"> — </span>
            </div>
          </li>

          <li
            v-for="placeholder in flattenPlaceholders(group)"
            :key="placeholder.id"
            class="flex items-center justify-between gap-2 bg-surface-container/40 px-3 py-2.5 text-xs text-on-surface-variant"
          >
            <div class="flex items-center gap-2">
              <span aria-hidden="true" class="inline-flex"><Icon name="time" size="sm" /></span>
              <span class="font-medium">{{ placeholder.label }}</span>
            </div>
            <span class="text-[11px]">{{ placeholder.statusText }}</span>
          </li>
        </ul>
      </Card>
    </div>
  </section>
</template>

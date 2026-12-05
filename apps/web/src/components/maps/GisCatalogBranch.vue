<script setup lang="ts">
import { CollapsibleContent, CollapsibleRoot, CollapsibleTrigger } from 'reka-ui'
import Button from '@southneuhof/loom/components/base/Button.vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import Spinner from '@southneuhof/loom/components/base/Spinner.vue'
import type { GisCatalogPlaceholder, GisFilteredSubgroup, GisLayerDefinition } from './gisCatalog'
import { gisLayerPreviewPresentation } from './gisStyles'

defineOptions({ name: 'GisCatalogBranch' })

const props = defineProps<{
  layers: readonly GisLayerDefinition[]
  subgroups: readonly GisFilteredSubgroup[]
  placeholders: readonly GisCatalogPlaceholder[]
  available: readonly string[]
  selected: readonly string[]
  loading: boolean
  loadingCodes: readonly string[]
  isFiltering: boolean
  expandedSubgroups: Record<string, boolean>
}>()

const emit = defineEmits<{
  toggle: [id: string, code: string]
  'toggle-subgroup': [id: string, open: boolean]
}>()

function countNodeLayers(node: GisFilteredSubgroup): GisLayerDefinition[] {
  return [...node.layers, ...node.subgroups.flatMap(countNodeLayers)]
}

function subgroupStats(node: GisFilteredSubgroup) {
  const all = countNodeLayers(node)
  const activeCount = all.filter((layer) => props.selected.includes(layer.id)).length
  const availableCount = all.filter((layer) => props.available.includes(layer.code)).length
  return { activeCount, availableCount, totalCount: all.length }
}

function isSubgroupOpen(node: GisFilteredSubgroup) {
  if (!node.collapsible || props.isFiltering) return true
  return props.expandedSubgroups[node.id] ?? node.defaultExpanded
}
</script>

<template>
  <div class="grid gap-1">
    <Button
      v-for="layer in layers"
      :key="layer.id"
      type="button"
      toggle
      :selected="selected.includes(layer.id)"
      :disabled="loading || !available.includes(layer.code)"
      :variant="selected.includes(layer.id) ? 'tonal' : 'text'"
      class="h-auto min-h-9 w-full justify-start gap-2 rounded-lg px-2 py-1.5 text-left whitespace-normal [&>span:nth-child(2)]:flex [&>span:nth-child(2)]:min-w-0 [&>span:nth-child(2)]:flex-1 disabled:bg-transparent disabled:text-on-surface-variant"
      v-bind="{ role: 'checkbox', 'aria-checked': selected.includes(layer.id) }"
      @update:selected="emit('toggle', layer.id, layer.code)"
    >
      <template #icon>
        <span aria-hidden="true">
          <Icon :name="selected.includes(layer.id) ? 'checkbox' : 'checkbox-blank'" size="lg" />
        </span>
      </template>
      <span class="flex min-w-0 flex-1 items-center gap-2 text-left">
        <span v-if="gisLayerPreviewPresentation(layer.id).kind === 'raster'" aria-hidden="true" class="grid size-3.5 shrink-0 grid-cols-2 overflow-hidden rounded-sm border border-outline/40">
          <span v-for="(color, index) in gisLayerPreviewPresentation(layer.id).colors" :key="index" :style="{ backgroundColor: color }" />
        </span>
        <span v-else aria-hidden="true" class="shrink-0" :class="gisLayerPreviewPresentation(layer.id).className" :style="gisLayerPreviewPresentation(layer.id).style" />
        <span class="min-w-0 flex-1">
          <span class="block truncate text-xs font-medium leading-4">{{ layer.label }}</span>
          <span v-if="!loading && !available.includes(layer.code)" class="block text-[11px] leading-3 text-on-surface-variant">Belum diunggah</span>
        </span>
        <span v-if="loadingCodes.includes(layer.code) && selected.includes(layer.id)" role="status" :aria-label="`Memuat ${layer.label}`">
          <Spinner class="h-4 w-4 !min-h-0 shrink-0" />
        </span>
      </span>
    </Button>

    <div
      v-for="placeholder in placeholders"
      :key="placeholder.id"
      class="flex items-start gap-2 rounded-lg border border-dashed border-outline-variant/70 bg-surface-container/50 px-2.5 py-2 text-on-surface-variant"
    >
      <span aria-hidden="true" class="mt-0.5 inline-flex shrink-0">
        <Icon name="time" size="sm" />
      </span>
      <span class="min-w-0 flex-1">
        <span class="block text-xs font-medium leading-4">{{ placeholder.label }}</span>
        <span class="block text-[11px] leading-4">{{ placeholder.statusText }}</span>
      </span>
    </div>

    <template v-for="subgroup in subgroups" :key="subgroup.id">
      <CollapsibleRoot
        v-if="subgroup.collapsible"
        :open="isSubgroupOpen(subgroup)"
        class="mt-1 rounded-lg border border-outline-variant/50 bg-surface-container/60"
        @update:open="(value) => emit('toggle-subgroup', subgroup.id, value)"
      >
        <CollapsibleTrigger as-child>
          <Button
            type="button"
            variant="text"
            class="h-auto min-h-9 w-full justify-between gap-2 rounded-lg px-2 py-1.5 text-left whitespace-normal [&>span:first-child]:flex [&>span:first-child]:min-w-0 [&>span:first-child]:flex-1 [&>span:first-child]:items-center [&>span:first-child]:justify-between [&>span:first-child]:gap-2"
          >
            <span class="min-w-0 flex-1">
              <span class="block truncate text-xs font-semibold leading-4 text-on-surface">{{ subgroup.title }}</span>
              <span v-if="subgroup.description" class="block truncate text-[11px] leading-3 text-on-surface-variant">{{ subgroup.description }}</span>
            </span>
            <span class="flex shrink-0 items-center gap-1.5">
              <span
                v-if="subgroupStats(subgroup).activeCount > 0"
                class="rounded-full bg-secondary-container px-1.5 py-0.5 text-[10px] font-semibold leading-3 text-on-secondary-container tabular-nums"
              >
                {{ subgroupStats(subgroup).activeCount }} aktif
              </span>
              <span v-else class="text-[11px] text-on-surface-variant tabular-nums"> {{ subgroupStats(subgroup).availableCount }}/{{ subgroupStats(subgroup).totalCount }} </span>
              <Icon
                name="arrow-down-s"
                size="base"
                class="text-on-surface-variant transition-transform duration-200 motion-reduce:transition-none"
                :class="{ 'rotate-180': isSubgroupOpen(subgroup) }"
              />
            </span>
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent class="overflow-hidden border-t border-outline-variant/40 px-1.5 py-1.5">
          <GisCatalogBranch
            :layers="subgroup.layers"
            :subgroups="subgroup.subgroups"
            :placeholders="subgroup.placeholders"
            :available="available"
            :selected="selected"
            :loading="loading"
            :loading-codes="loadingCodes"
            :is-filtering="isFiltering"
            :expanded-subgroups="expandedSubgroups"
            @toggle="(id, code) => emit('toggle', id, code)"
            @toggle-subgroup="(id, open) => emit('toggle-subgroup', id, open)"
          />
        </CollapsibleContent>
      </CollapsibleRoot>

      <div v-else class="mt-1.5 space-y-1">
        <p class="px-2 text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">{{ subgroup.title }}</p>
        <GisCatalogBranch
          :layers="subgroup.layers"
          :subgroups="subgroup.subgroups"
          :placeholders="subgroup.placeholders"
          :available="available"
          :selected="selected"
          :loading="loading"
          :loading-codes="loadingCodes"
          :is-filtering="isFiltering"
          :expanded-subgroups="expandedSubgroups"
          @toggle="(id, code) => emit('toggle', id, code)"
          @toggle-subgroup="(id, open) => emit('toggle-subgroup', id, open)"
        />
      </div>
    </template>
  </div>
</template>

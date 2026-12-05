<script setup lang="ts">
import { computed, ref } from 'vue'
import { CollapsibleContent, CollapsibleRoot, CollapsibleTrigger } from 'reka-ui'
import Button from '@southneuhof/loom/components/base/Button.vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import SearchBox from '@southneuhof/loom/components/inputs/SearchBox.vue'
import GisCatalogBranch from './GisCatalogBranch.vue'
import { collectGroupBulkToggleLayers, collectGroupLayers, filterGisCatalog, gisLayers, type GisFilteredGroup } from './gisCatalog'

const props = defineProps<{
  available: readonly string[]
  selected: readonly string[]
  loading: boolean
  loadingCodes: readonly string[]
  error: string
}>()

const emit = defineEmits<{
  toggle: [id: string, code: string]
  'toggle-group': [layers: { id: string; code: string }[], active: boolean]
  'clear-all': []
  retry: []
}>()

const expandedGroups = defineModel<Record<string, boolean>>('expandedGroups', { default: () => ({}) })
const expandedSubgroups = defineModel<Record<string, boolean>>('expandedSubgroups', { default: () => ({}) })
const searchQuery = ref('')

const isFiltering = computed(() => searchQuery.value.trim().length > 0)
const filteredGroups = computed(() => filterGisCatalog(searchQuery.value))
const totalLayerCount = gisLayers.length

function isGroupOpen(group: GisFilteredGroup) {
  if (isFiltering.value) return true
  return expandedGroups.value[group.id] ?? group.defaultExpanded
}

function setGroupOpen(groupId: string, open: boolean) {
  if (isFiltering.value) return
  expandedGroups.value = { ...expandedGroups.value, [groupId]: open }
}

function setSubgroupOpen(subgroupId: string, open: boolean) {
  if (isFiltering.value) return
  expandedSubgroups.value = { ...expandedSubgroups.value, [subgroupId]: open }
}

function groupStats(group: GisFilteredGroup) {
  const all = collectGroupLayers(group)
  const activeCount = all.filter((layer) => props.selected.includes(layer.id)).length
  const availableCount = all.filter((layer) => props.available.includes(layer.code)).length
  const eligibleVectorLayers = collectGroupBulkToggleLayers(group)
    .filter((layer) => props.available.includes(layer.code))
    .map((layer) => ({ id: layer.id, code: layer.code }))
  const allEligibleSelected = eligibleVectorLayers.length > 0 && eligibleVectorLayers.every((layer) => props.selected.includes(layer.id))
  return {
    activeCount,
    availableCount,
    totalCount: all.length,
    eligibleVectorLayers,
    allEligibleSelected,
  }
}

function resetSearch() {
  searchQuery.value = ''
}
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div class="shrink-0 space-y-2 border-b border-outline-variant/60 px-3 pb-2.5 pt-3">
      <div class="flex items-center justify-between gap-2">
        <div class="flex min-w-0 items-center gap-2">
          <span v-if="selected.length" class="inline-flex items-center rounded-full bg-secondary-container px-2 py-0.5 text-xs font-semibold text-on-secondary-container tabular-nums">
            {{ selected.length }} aktif
          </span>
          <span v-else class="text-xs font-medium text-on-surface-variant tabular-nums"> {{ filteredGroups.length }} grup · {{ totalLayerCount }} lapisan </span>
        </div>
        <Button v-if="selected.length" type="button" variant="text" color="error" class="h-7 min-w-0 rounded-lg px-2 text-xs font-medium" @click="emit('clear-all')"> Bersihkan semua </Button>
      </div>

      <div class="relative">
        <SearchBox
          v-model="searchQuery"
          :debounced="false"
          placeholder="Cari lapisan atau grup…"
          v-bind="{ type: 'search', autocomplete: 'off', 'aria-label': 'Filter lapisan peta' }"
          class="!gap-2 !rounded-xl bg-surface-container-low/80 !py-1.5 !pl-3 !pr-9 text-xs text-on-surface"
        />
        <Button
          v-if="searchQuery"
          type="button"
          kind="icon"
          variant="standard"
          ariaLabel="Hapus pencarian lapisan"
          class="absolute right-0.5 top-1/2 h-7 w-7 min-w-7 -translate-y-1/2 p-1 text-base"
          @click="resetSearch"
        >
          <template #icon><Icon name="close" size="sm" /></template>
        </Button>
      </div>

      <p v-if="error" role="alert" class="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-error-container/60 px-2.5 py-1.5 text-xs text-on-error-container">
        <span>{{ error }}</span>
        <Button type="button" variant="text" color="error" class="h-7 min-w-0 px-2 text-xs" @click="emit('retry')">Coba lagi</Button>
      </p>
    </div>

    <div class="min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain p-2">
      <div v-if="!filteredGroups.length" class="flex flex-col items-center gap-2 px-4 py-8 text-center text-xs text-on-surface-variant">
        <p>Tidak ada lapisan yang cocok dengan "{{ searchQuery.trim() }}".</p>
        <Button type="button" variant="tonal" class="h-8 min-w-0 px-3 text-xs" @click="resetSearch">Reset pencarian</Button>
      </div>

      <CollapsibleRoot
        v-for="group in filteredGroups"
        :key="group.id"
        :open="isGroupOpen(group)"
        class="overflow-hidden rounded-xl border border-outline-variant/60 bg-surface-container-low/70"
        @update:open="(value) => setGroupOpen(group.id, value)"
      >
        <div class="flex items-center gap-1 p-1">
          <CollapsibleTrigger as-child>
            <Button
              type="button"
              variant="text"
              class="h-auto min-h-10 min-w-0 flex-1 justify-start gap-2 rounded-lg px-2 py-1.5 text-left whitespace-normal [&>span:nth-child(2)]:flex [&>span:nth-child(2)]:min-w-0 [&>span:nth-child(2)]:flex-1 [&>span:nth-child(2)]:items-center [&>span:nth-child(2)]:justify-between [&>span:nth-child(2)]:gap-2"
            >
              <template #icon>
                <span aria-hidden="true" class="text-primary">
                  <Icon :name="group.icon" size="base" />
                </span>
              </template>
              <span class="min-w-0 flex-1">
                <span class="block text-xs font-semibold leading-4 text-on-surface">{{ group.title }}</span>
                <span class="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] leading-3 text-on-surface-variant">
                  <span v-if="groupStats(group).activeCount > 0" class="rounded-full bg-secondary-container px-1.5 py-0.5 text-[10px] font-semibold text-on-secondary-container tabular-nums">
                    {{ groupStats(group).activeCount }} aktif
                  </span>
                  <span class="tabular-nums">{{ groupStats(group).availableCount }}/{{ groupStats(group).totalCount }}</span>
                </span>
              </span>
              <span aria-hidden="true" class="inline-flex shrink-0 text-on-surface-variant">
                <Icon name="arrow-down-s" size="base" class="transition-transform duration-200 motion-reduce:transition-none" :class="{ 'rotate-180': isGroupOpen(group) }" />
              </span>
            </Button>
          </CollapsibleTrigger>

          <Button
            v-if="groupStats(group).eligibleVectorLayers.length > 0"
            type="button"
            :variant="groupStats(group).allEligibleSelected ? 'tonal' : 'text'"
            :disabled="loading"
            class="h-7 min-w-0 shrink-0 rounded-lg px-2 text-[11px] font-medium"
            @click="emit('toggle-group', groupStats(group).eligibleVectorLayers, !groupStats(group).allEligibleSelected)"
          >
            {{ groupStats(group).allEligibleSelected ? 'Matikan grup' : 'Aktifkan grup' }}<span class="sr-only">{{ ` ${group.title}` }}</span>
          </Button>
        </div>

        <CollapsibleContent class="overflow-hidden border-t border-outline-variant/40 px-1.5 py-1.5">
          <GisCatalogBranch
            :layers="group.layers"
            :subgroups="group.subgroups"
            :placeholders="group.placeholders"
            :available="available"
            :selected="selected"
            :loading="loading"
            :loading-codes="loadingCodes"
            :is-filtering="isFiltering"
            :expanded-subgroups="expandedSubgroups"
            @toggle="(id, code) => emit('toggle', id, code)"
            @toggle-subgroup="setSubgroupOpen"
          />
        </CollapsibleContent>
      </CollapsibleRoot>
    </div>
  </div>
</template>

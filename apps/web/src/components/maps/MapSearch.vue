<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { onClickOutside } from '@vueuse/core'
import Button from '@southneuhof/loom/components/base/Button.vue'
import Card from '@southneuhof/loom/components/base/Card.vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import SearchBox from '@southneuhof/loom/components/inputs/SearchBox.vue'
import type { MapSearchResult } from './mapSearch'

const props = defineProps<{
  results: readonly MapSearchResult[]
  mobile: boolean
}>()

const emit = defineEmits<{
  select: [result: MapSearchResult]
}>()

const query = defineModel<string>('query', { default: '' })
const mobileExpanded = ref(false)
const dropdownOpen = ref(false)
const activeIndex = ref(-1)
const container = ref<HTMLElement>()
const listboxId = useId()

const showInput = computed(() => !props.mobile || mobileExpanded.value)
const showDropdown = computed(() => showInput.value && dropdownOpen.value && query.value.trim().length > 0)

function closeDropdown() {
  dropdownOpen.value = false
  activeIndex.value = -1
}

onClickOutside(container, () => {
  closeDropdown()
  if (props.mobile && !query.value.trim()) mobileExpanded.value = false
})

watch(
  () => props.mobile,
  (isMobile) => {
    if (!isMobile) mobileExpanded.value = false
    closeDropdown()
  }
)

watch(query, (value) => {
  activeIndex.value = -1
  if (value.trim()) dropdownOpen.value = true
  else dropdownOpen.value = false
})

async function expandMobileSearch() {
  mobileExpanded.value = true
  await nextTick()
  container.value?.querySelector<HTMLInputElement>('input')?.focus()
}

function collapseMobileSearch() {
  query.value = ''
  closeDropdown()
  mobileExpanded.value = false
}

function clearQuery() {
  query.value = ''
  closeDropdown()
  container.value?.querySelector<HTMLInputElement>('input')?.focus()
}

function selectResult(result: MapSearchResult) {
  if (result.disabled) return
  emit('select', result)
  closeDropdown()
  if (props.mobile) mobileExpanded.value = false
}

function onInputKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    if (showDropdown.value) {
      closeDropdown()
      return
    }
    if (props.mobile) collapseMobileSearch()
    return
  }
  if (!props.results.length) return
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    dropdownOpen.value = true
    activeIndex.value = activeIndex.value < props.results.length - 1 ? activeIndex.value + 1 : 0
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    dropdownOpen.value = true
    activeIndex.value = activeIndex.value > 0 ? activeIndex.value - 1 : props.results.length - 1
  } else if (event.key === 'Enter' && showDropdown.value) {
    const candidate = props.results[activeIndex.value] ?? props.results.find((entry) => !entry.disabled)
    if (candidate && !candidate.disabled) {
      event.preventDefault()
      selectResult(candidate)
    }
  }
}
</script>

<template>
  <div ref="container" class="pointer-events-auto relative" :class="showInput ? 'w-full' : 'w-fit'">
    <Button
      v-if="mobile && !mobileExpanded"
      type="button"
      variant="elevated"
      class="h-9 min-w-0 gap-1.5 rounded-full border border-outline-variant/60 bg-surface-container-low/95 px-3 text-xs font-medium text-on-surface shadow-sm backdrop-blur-md"
      @click="expandMobileSearch"
    >
      <template #icon><Icon name="search" size="base" /></template>
      Cari peta…
    </Button>

    <div v-else class="relative flex items-center gap-1.5">
      <div class="relative min-w-0 flex-1 rounded-full bg-surface-container-low/95 text-on-surface shadow-md backdrop-blur-md">
        <SearchBox
          v-model="query"
          :debounced="false"
          placeholder="Cari pin, EWS, dusun, atau lapisan…"
          v-bind="{
            role: 'combobox',
            type: 'search',
            autocomplete: 'off',
            'aria-label': 'Cari pin, stasiun EWS, dusun, atau lapisan peta',
            'aria-autocomplete': 'list',
            'aria-expanded': showDropdown,
            'aria-controls': listboxId,
            'aria-activedescendant': activeIndex >= 0 ? `${listboxId}-${activeIndex}` : undefined,
            onFocus: () => {
              dropdownOpen = Boolean(query.trim())
            },
            onKeydown: onInputKeydown,
          }"
          class="!gap-2.5 !py-2 !pl-3.5 text-sm text-on-surface"
          :class="query ? '!pr-10' : '!pr-4'"
        />
        <Button v-if="query" type="button" kind="icon" variant="standard" ariaLabel="Hapus pencarian peta" class="absolute right-1 top-1/2 h-8 w-8 min-w-8 -translate-y-1/2 p-1" @click="clearQuery">
          <template #icon><Icon name="close" size="base" /></template>
        </Button>
      </div>

      <Button
        v-if="mobile"
        type="button"
        kind="icon"
        variant="elevated"
        ariaLabel="Tutup pencarian peta"
        class="h-9 w-9 min-w-9 shrink-0 border border-outline-variant/60 bg-surface-container-low/95 text-on-surface shadow-sm backdrop-blur-md"
        @click="collapseMobileSearch"
      >
        <template #icon><Icon name="close" size="base" /></template>
      </Button>
    </div>

    <Card
      v-if="showDropdown"
      variant="elevated"
      color="surfaceContainer"
      class="absolute inset-x-0 top-full z-[600] mt-1.5 max-h-72 gap-0 overflow-y-auto overscroll-contain border border-outline-variant/70 p-1.5 shadow-xl"
    >
      <div v-if="!results.length" role="status" class="px-3 py-4 text-center text-xs text-on-surface-variant">Tidak ada hasil untuk "{{ query.trim() }}".</div>

      <div v-else :id="listboxId" role="listbox" aria-label="Hasil pencarian peta" class="grid gap-0.5">
        <Button
          v-for="(result, index) in results"
          :key="result.id"
          type="button"
          variant="text"
          :disabled="result.disabled"
          v-bind="{
            id: `${listboxId}-${index}`,
            role: 'option',
            tabindex: -1,
            'aria-selected': activeIndex === index,
          }"
          class="h-auto min-h-10 w-full justify-start gap-2.5 rounded-xl px-2.5 py-2 text-left whitespace-normal [&>span:nth-child(2)]:flex [&>span:nth-child(2)]:min-w-0 [&>span:nth-child(2)]:flex-1 [&>span:nth-child(2)]:items-center [&>span:nth-child(2)]:justify-between [&>span:nth-child(2)]:gap-2"
          :class="activeIndex === index ? 'bg-secondary-container text-on-secondary-container' : 'text-on-surface'"
          @pointerdown.prevent
          @mouseenter="activeIndex = index"
          @click="selectResult(result)"
        >
          <template #icon>
            <span aria-hidden="true" class="text-primary">
              <Icon :name="result.icon" size="base" />
            </span>
          </template>
          <span class="min-w-0 flex-1">
            <span class="block truncate text-xs font-semibold leading-4">{{ result.title }}</span>
            <span class="block truncate text-[11px] leading-4 text-on-surface-variant">{{ result.subtitle }}</span>
          </span>
          <span class="shrink-0 rounded-full bg-surface-container-highest px-2 py-0.5 text-[10px] font-medium text-on-surface-variant">
            {{ result.badge }}
          </span>
        </Button>
      </div>
    </Card>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { onClickOutside, useElementSize } from '@vueuse/core'
import { CollapsibleContent, CollapsibleRoot } from 'reka-ui'
import Button from '@southneuhof/loom/components/base/Button.vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import SearchBox from '@southneuhof/loom/components/inputs/SearchBox.vue'

export type MapSearchItem = {
  id: string
  title: string
  detail: string
  icon: InstanceType<typeof Icon>['$props']['name']
  select: () => void | Promise<void>
}

const props = defineProps<{ items: MapSearchItem[]; loading: boolean }>()
const query = ref('')
const open = ref(false)
const active = ref(-1)
const root = ref<HTMLElement>()
const surface = ref<HTMLElement>()
const { height: surfaceHeight } = useElementSize(surface, undefined, { box: 'border-box' })
const listId = useId()
const searchText = computed(() => query.value.trim().toLocaleLowerCase('id'))
const resultText = computed<string>((previous) => searchText.value || previous || '')
const expanded = computed(() => open.value && Boolean(searchText.value))
const results = computed(() => {
  if (!resultText.value) return []
  const terms = resultText.value.split(/\s+/)
  return props.items
    .map((item) => ({ item, title: item.title.toLocaleLowerCase('id'), text: `${item.title} ${item.detail}`.toLocaleLowerCase('id') }))
    .filter(({ text }) => terms.every((term) => text.includes(term)))
    .sort((left, right) => Number(right.title.startsWith(resultText.value)) - Number(left.title.startsWith(resultText.value)) || left.item.title.localeCompare(right.item.title, 'id'))
    .slice(0, 16)
    .map(({ item }) => item)
})

function input() {
  return root.value?.querySelector<HTMLInputElement>('input')
}

function close() {
  open.value = false
  active.value = -1
}

function clearQuery() {
  query.value = ''
  input()?.focus()
}

function onFocusOut(event: FocusEvent) {
  if (!(event.relatedTarget instanceof Node) || !root.value?.contains(event.relatedTarget)) close()
}

function select(item: MapSearchItem) {
  close()
  input()?.blur()
  void item.select()
}

async function onKeydown(event: KeyboardEvent) {
  if (event.isComposing) return
  if (event.key === 'Escape' && expanded.value) {
    event.preventDefault()
    close()
    return
  }
  if (event.key === 'Enter' && expanded.value) {
    const item = results.value[active.value < 0 ? 0 : active.value]
    if (item) {
      event.preventDefault()
      select(item)
    }
    return
  }
  if (!searchText.value || !results.value.length || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return
  event.preventDefault()
  open.value = true
  const last = results.value.length - 1
  active.value = event.key === 'ArrowDown' ? (active.value >= last ? 0 : active.value + 1) : active.value <= 0 ? last : active.value - 1
  await nextTick()
  document.getElementById(`${listId}-${active.value}`)?.scrollIntoView({ block: 'nearest' })
}

onClickOutside(root, close)
watch(results, () => {
  active.value = -1
})
watch(query, () => {
  open.value = true
})
</script>

<template>
  <CollapsibleRoot :open="expanded" as-child>
    <div ref="root" class="map-search relative" @focusout="onFocusOut">
      <CollapsibleContent class="map-search-card map-drawer">
        <div class="map-search-result-size" :style="{ height: surfaceHeight ? `${surfaceHeight}px` : undefined }">
          <div ref="surface" class="map-drawer-surface">
            <div :id="listId" role="listbox" aria-label="Hasil pencarian peta" class="map-search-options grid gap-0.5 overflow-y-auto overscroll-contain">
              <Button
                v-for="(result, index) in results"
                :key="result.id"
                type="button"
                variant="text"
                v-bind="{ id: `${listId}-${index}`, role: 'option', tabindex: -1, 'aria-selected': active === index }"
                class="h-auto min-h-10 w-full justify-start rounded-xl px-4 py-1 text-left [&>span:nth-child(2)]:min-w-0"
                :class="active === index ? 'bg-secondary-container text-on-secondary-container' : 'bg-surface-container-low text-on-surface'"
                @mousedown.prevent
                @click="select(result)"
              >
                <template #icon><Icon :name="result.icon" size="lg" /></template>
                <span class="min-w-0">
                  <span class="block truncate">{{ result.title }}</span>
                  <span class="block truncate text-xs font-normal text-on-surface-variant">{{ result.detail }}</span>
                </span>
              </Button>
            </div>
            <p v-if="!results.length" role="status" class="map-search-empty px-3 pt-3 text-sm text-on-surface-variant">
              {{ loading ? 'Memuat data peta…' : 'Tidak ada hasil.' }}
            </p>
          </div>
        </div>
      </CollapsibleContent>
      <div class="map-search-pill map-drawer-trigger">
        <SearchBox
          v-model="query"
          :debounced="false"
          placeholder="Cari di peta"
          v-bind="{
            role: 'combobox',
            'aria-label': 'Cari di peta',
            'aria-autocomplete': 'list',
            'aria-expanded': expanded,
            'aria-controls': expanded ? listId : undefined,
            'aria-activedescendant': expanded && active >= 0 ? `${listId}-${active}` : undefined,
            autocomplete: 'off',
            enterkeyhint: 'search',
            onFocus: () => (open = true),
            onKeydown,
          }"
          class="map-search-input items-center rounded-full pl-4 pr-12"
        />
        <Button v-if="query" type="button" kind="icon" variant="standard" ariaLabel="Hapus pencarian" class="absolute right-1 top-1/2 size-9 min-w-9 -translate-y-1/2" @click="clearQuery">
          <template #icon><Icon name="close" /></template>
        </Button>
      </div>
    </div>
  </CollapsibleRoot>
</template>

<style scoped>
.map-search-result-size {
  @apply bg-surface-container-low;
}
.map-drawer-surface {
  padding: 0;
}
.map-search-pill:focus-within {
  @apply bg-surface-container-high;
}
.map-search-card[data-state='open'] + .map-search-pill {
  border-radius: 0 0 var(--map-drawer-overlap) var(--map-drawer-overlap);
  box-shadow: none;
}
.map-search-card[data-state='open'] + .map-search-pill::before {
  @apply pointer-events-none absolute inset-x-0 bg-surface-container-low content-[''];
  bottom: 100%;
  height: 0.5rem;
}
@media (prefers-reduced-motion: no-preference) {
  .map-search-result-size {
    transition: height 180ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .map-search-pill {
    transition: border-radius 180ms ease;
  }
}
.map-search-options {
  @apply bg-surface-container-low;
  max-height: clamp(3rem, calc(100dvh - var(--map-keyboard-offset, 0px) - 15rem), 16rem);
}
.map-search-options:not(:empty),
.map-search-empty {
  padding-bottom: var(--map-drawer-overlap);
}
.map-search-input {
  height: var(--map-control-size);
  outline: none;
}
.map-search-input :deep(input::placeholder) {
  @apply text-on-surface-variant;
}
</style>

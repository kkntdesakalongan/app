<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { onClickOutside } from '@vueuse/core'
import Button from '@southneuhof/loom/components/base/Button.vue'
import Card from '@southneuhof/loom/components/base/Card.vue'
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
const emit = defineEmits<{ openResults: [] }>()
const query = ref('')
const open = ref(false)
const active = ref(-1)
const root = ref<HTMLElement>()
const listId = useId()
const searchText = computed(() => query.value.trim().toLocaleLowerCase('id'))
const expanded = computed(() => open.value && Boolean(searchText.value))
const results = computed(() => {
  if (!searchText.value) return []
  const terms = searchText.value.split(/\s+/)
  return props.items
    .map((item) => ({ item, title: item.title.toLocaleLowerCase('id'), text: `${item.title} ${item.detail}`.toLocaleLowerCase('id') }))
    .filter(({ text }) => terms.every((term) => text.includes(term)))
    .sort((left, right) => Number(right.title.startsWith(searchText.value)) - Number(left.title.startsWith(searchText.value)) || left.item.title.localeCompare(right.item.title, 'id'))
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
  if (!results.value.length || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return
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
watch(expanded, (isExpanded) => {
  if (isExpanded) emit('openResults')
})
</script>

<template>
  <div ref="root" class="map-search relative isolate" @focusout="onFocusOut">
    <Transition name="map-search-results">
      <Card v-if="expanded" variant="elevated" color="surfaceContainerLow" class="map-search-card absolute inset-x-0 bottom-0 z-0 gap-0 shadow-lg">
        <div :id="listId" role="listbox" aria-label="Hasil pencarian peta" class="map-search-options grid gap-0.5 overflow-y-auto overscroll-contain">
          <Button
            v-for="(result, index) in results"
            :key="result.id"
            type="button"
            variant="text"
            v-bind="{ id: `${listId}-${index}`, role: 'option', tabindex: -1, 'aria-selected': active === index }"
            class="map-search-option h-auto w-full justify-start rounded-xl px-3 py-1 text-left [&>span:nth-child(2)]:min-w-0"
            :class="active === index ? 'bg-secondary-container text-on-secondary-container' : 'text-on-surface'"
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
        <p v-if="!results.length" role="status" class="px-3 py-3 text-sm text-on-surface-variant">
          {{ loading ? 'Memuat data peta…' : 'Tidak ada hasil.' }}
        </p>
      </Card>
    </Transition>
    <div class="map-search-pill relative z-10 rounded-full bg-surface-container-highest text-on-surface shadow-md">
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
        class="map-search-input items-center rounded-full pl-4 pr-12 outline-none focus-within:outline focus-within:outline-2 focus-within:outline-primary"
      />
      <Button v-if="query" type="button" kind="icon" variant="standard" ariaLabel="Hapus pencarian" class="map-search-clear absolute right-1 top-1/2 -translate-y-1/2" @click="clearQuery">
        <template #icon><Icon name="close" /></template>
      </Button>
    </div>
  </div>
</template>

<style scoped>
.map-search {
  --map-search-radius: calc(var(--map-control-size) / 2);
}
.map-search-card {
  padding: 0.375rem 0.375rem calc(var(--map-control-size) + 0.375rem);
  border-radius: var(--map-search-radius);
}
.map-search-options {
  max-height: clamp(3rem, var(--map-search-space), 16rem);
  border-radius: calc(var(--map-search-radius) - 0.375rem) calc(var(--map-search-radius) - 0.375rem) 0 0;
}
.map-search-input {
  height: var(--map-control-size);
}
.map-search-option {
  min-height: var(--map-control-size);
}
.map-search-clear {
  --map-search-clear-size: calc(var(--map-control-size) - 0.25rem);
  width: var(--map-search-clear-size);
  min-width: var(--map-search-clear-size);
  height: var(--map-search-clear-size);
}
.map-search-input :deep(input::placeholder) {
  @apply text-on-surface-variant;
}
@media (prefers-reduced-motion: no-preference) {
  .map-search-results-enter-active,
  .map-search-results-leave-active {
    transition:
      clip-path 280ms cubic-bezier(0.22, 1, 0.36, 1),
      opacity 200ms ease,
      transform 280ms cubic-bezier(0.22, 1, 0.36, 1);
    clip-path: inset(0 round var(--map-search-radius));
  }
  .map-search-results-enter-from,
  .map-search-results-leave-to {
    clip-path: inset(calc(100% - var(--map-control-size)) 0 0 round var(--map-search-radius));
    opacity: 0;
    transform: translateY(0.375rem);
  }
  .map-search-results-leave-active {
    pointer-events: none;
  }
}
</style>

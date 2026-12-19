<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { breakpointsTailwind, useBreakpoints, useElementSize } from '@vueuse/core'
import { Button, IconButton } from '@southneuhof/loom-m3-vue'
import { Icon } from '@southneuhof/loom'
import type { MapSearchItem } from './MapSearch.vue'
import { commodityPhotos, villageCommodities } from '@/assets/commodities/photos'
import { formatAttribute, type CropCommodityItem } from './progeoPopups'

const props = defineProps<{
  dusun: string[]
  selected?: string
  population?: number
  households?: number
  fruits: string[]
  crops: CropCommodityItem[]
  fields: [string, unknown][]
  healthCount: number
  groups: { title: string; items: MapSearchItem[] }[]
  loading: boolean
  failed: boolean
}>()
const emit = defineEmits<{
  close: []
  overview: []
  select: [name: string]
  retry: []
}>()
const expanded = ref(false)
defineExpose({ collapse: () => (expanded.value = false) })
const sheet = ref<HTMLElement>()
const summary = ref<HTMLElement>()
const { height: summaryHeight } = useElementSize(summary, undefined, { box: 'border-box' })
const dragHeight = ref<number>()
const mobile = useBreakpoints(breakpointsTailwind).smaller('lg')
const content = ref<HTMLElement>()
const details = ref<HTMLElement>()
const { height: detailsHeight } = useElementSize(details, undefined, { box: 'border-box' })
const detailsInert = computed(() => mobile.value && !expanded.value && dragHeight.value === undefined)
let drag: { id: number; x: number; y: number; height: number; scrollable: boolean } | undefined

function startPointerDrag(event: PointerEvent) {
  if (event.pointerType === 'touch' || event.button !== 0 || !sheet.value || !(event.currentTarget instanceof HTMLElement)) return
  event.currentTarget.setPointerCapture(event.pointerId)
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, height: sheet.value.offsetHeight, scrollable: false }
}

function startDrag(event: TouchEvent) {
  if (!mobile.value || event.touches.length !== 1 || !sheet.value) return
  const touch = event.touches[0]
  const scrollable = event.target instanceof Node && Boolean(content.value?.contains(event.target))
  drag = { id: touch.identifier, x: touch.clientX, y: touch.clientY, height: sheet.value.offsetHeight, scrollable }
}

function dragPoint(event: TouchEvent | PointerEvent) {
  if ('changedTouches' in event) return Array.from(event.changedTouches).find(({ identifier }) => identifier === drag?.id)
  if (event.pointerType !== 'touch' && event.pointerId === drag?.id) return event
}

function moveDrag(event: TouchEvent | PointerEvent) {
  if (!drag) return
  const touch = dragPoint(event)
  if (!touch) return
  const distance = drag.y - touch.clientY
  if (dragHeight.value === undefined) {
    if (Math.abs(distance) < 8) return
    if (!event.cancelable || Math.abs(touch.clientX - drag.x) > Math.abs(distance) || (expanded.value && drag.scrollable && (distance > 0 || (content.value?.scrollTop ?? 0) > 0))) {
      drag = undefined
      return
    }
  }
  event.preventDefault()
  dragHeight.value = drag.height + distance
}

function finishDrag(event: TouchEvent | PointerEvent) {
  if (!drag || !dragPoint(event)) return
  const distance = (dragHeight.value ?? drag.height) - drag.height
  drag = undefined
  if ((event.type === 'touchend' || event.type === 'pointerup') && Math.abs(distance) >= 32) {
    if (distance < 0 && !expanded.value) {
      emit('close')
      return
    }
    expanded.value = distance > 0
  }
  dragHeight.value = undefined
}
const title = ref<HTMLHeadingElement>()
onMounted(() => {
  if (mobile.value) title.value?.focus({ preventScroll: true })
})
const switchHeight = ref<number>()
let focusOverview = false

function goBack() {
  focusOverview = true
  emit('overview')
}

function leaveProfile(element: Element) {
  element.setAttribute('inert', '')
  element.setAttribute('aria-hidden', 'true')
  if (!mobile.value || !sheet.value) return
  switchHeight.value = sheet.value.getBoundingClientRect().height
}

async function enterProfile() {
  await nextTick()
  if (summary.value && details.value) {
    summaryHeight.value = summary.value.getBoundingClientRect().height
    detailsHeight.value = details.value.getBoundingClientRect().height
  }
  switchHeight.value = undefined
}

function finishProfileSwitch() {
  if (focusOverview && !props.selected) title.value?.focus({ preventScroll: true })
  focusOverview = false
}
const number = new Intl.NumberFormat('id-ID')
const fruitItems = computed(() => props.fruits.map((name) => ({ name, ...commodityPhotos[name] })))
const cropItems = computed(() => {
  if (props.selected) return props.crops.map((item) => ({ ...item, ...commodityPhotos[item.name] }))
  if (props.crops.length) return props.crops.map((item) => ({ ...item, ...commodityPhotos[item.name] }))
  return villageCommodities.map((item) => ({ ...item, amount: undefined as string | undefined }))
})
const stats = computed(() => {
  const counts = props.selected
    ? [
        { value: props.population, unit: 'jiwa' },
        { value: props.households, unit: 'KK' },
      ]
    : [
        { value: props.dusun.length || undefined, unit: 'dusun' },
        { value: props.loading || props.failed ? undefined : props.healthCount, unit: 'fasilitas kesehatan' },
      ]
  return counts.flatMap(({ value, unit }) => (value === undefined ? [] : [{ value: number.format(value), unit }]))
})
watch(
  expanded,
  (open) => {
    const page = content.value
    if (!page) return
    const visibleHeight = page.clientHeight - parseFloat(getComputedStyle(page).scrollPaddingBottom)
    page.scrollTop = open && visibleHeight < Math.floor(summaryHeight.value) ? summaryHeight.value : 0
  },
  { flush: 'post' }
)
</script>

<template>
  <aside
    id="kalongan-profile"
    ref="sheet"
    class="kalongan-profile text-on-surface shadow-xl"
    :class="{ 'profile-expanded': expanded, 'profile-dragging': dragHeight !== undefined }"
    :style="{
      '--profile-summary-height': summaryHeight ? `${summaryHeight}px` : undefined,
      '--profile-details-height': `${detailsHeight}px`,
      '--profile-switch-height': switchHeight === undefined ? undefined : `${switchHeight}px`,
      '--profile-drag-height': dragHeight === undefined ? undefined : `${dragHeight}px`,
    }"
    aria-labelledby="kalongan-profile-title"
    @touchstart.passive="startDrag"
    @touchmove="moveDrag"
    @touchend="finishDrag"
    @touchcancel="finishDrag"
    @keydown.esc.prevent="emit('close')"
  >
    <div
      class="flex h-6 shrink-0 cursor-ns-resize touch-none items-center justify-center lg:hidden"
      aria-hidden="true"
      @pointerdown="startPointerDrag"
      @pointermove="moveDrag"
      @pointerup="finishDrag"
      @pointercancel="finishDrag"
    >
      <div data-slot="sheet-handle" class="m-0" />
    </div>
    <Button
      type="button"
      variant="text"
      class="sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:top-0 focus-visible:inset-x-0 focus-visible:z-10 focus-visible:h-6 focus-visible:bg-surface-container lg:hidden"
      v-bind="{ 'aria-expanded': expanded, 'aria-controls': 'kalongan-profile-content' }"
      @click="expanded = !expanded"
    >
      {{ expanded ? 'Ringkas profil' : 'Perluas profil' }}
    </Button>
    <Transition name="profile-page" mode="out-in" @before-leave="leaveProfile" @enter="enterProfile" @after-enter="finishProfileSwitch">
      <div :key="selected ?? ''" ref="content" class="profile-page flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain lg:overflow-visible">
        <div ref="summary" class="shrink-0">
          <header class="flex items-center gap-1 px-4 lg:pt-3">
            <IconButton v-if="selected" type="button" variant="standard" ariaLabel="Kembali ke Kalongan" class="-ml-2 shrink-0" @click="goBack">
              <Icon name="arrow-left" />
            </IconButton>
            <h2 id="kalongan-profile-title" ref="title" tabindex="-1" class="relative min-w-0 text-xl font-semibold leading-tight tracking-tight" aria-live="polite">
              <span class="block">{{ selected ? `Dusun ${selected.toLocaleLowerCase('id').replace(/(^|\s)\S/g, (letter) => letter.toLocaleUpperCase('id'))}` : 'Desa Kalongan' }}</span>
            </h2>
            <IconButton type="button" variant="standard" ariaLabel="Tutup profil" class="ml-auto shrink-0" @click="emit('close')">
              <Icon name="close" />
            </IconButton>
          </header>
          <div class="px-4 pb-4" aria-live="polite">
            <p v-if="!selected" class="text-sm leading-relaxed">Kecamatan Ungaran Timur, Kabupaten Semarang</p>
            <ul v-if="stats.length" class="mt-2 flex flex-wrap gap-x-6 gap-y-1">
              <li v-for="{ value, unit } in stats" :key="unit" class="text-sm text-on-surface-variant">
                <span class="text-xl font-semibold tabular-nums text-on-surface">{{ value }}</span> {{ unit }}
              </li>
            </ul>
            <p v-else-if="!loading && selected" class="mt-2 text-sm text-on-surface-variant">Data penduduk belum tersedia.</p>
          </div>
        </div>
        <div
          id="kalongan-profile-content"
          class="profile-content shrink-0 px-4 lg:shrink lg:overflow-y-auto lg:overscroll-contain"
          :class="{ 'profile-content-compact': detailsInert }"
          :inert="detailsInert"
        >
          <div ref="details" class="relative flow-root">
            <div class="flow-root">
              <p v-if="loading" role="status" class="mt-3 text-sm text-on-surface-variant">Memuat data profil…</p>
              <div v-if="failed" class="mt-3 flex items-center justify-between gap-2 text-sm">
                <p>Sebagian data profil gagal dimuat.</p>
                <Button type="button" variant="text" @click="emit('retry')">Coba lagi</Button>
              </div>
              <section v-if="!selected && dusun.length" class="mt-5">
                <h3 class="mb-2 text-sm font-semibold">Dusun</h3>
                <ul class="grid grid-cols-2 gap-x-1">
                  <li v-for="name in dusun" :key="name">
                    <Button variant="text" type="button" class="w-full justify-start rounded-lg px-2 text-left text-sm capitalize" @click="emit('select', name)">
                      {{ name.toLocaleLowerCase('id') }}
                    </Button>
                  </li>
                </ul>
              </section>
              <dl v-if="fields.length" class="mb-4 text-sm">
                <div v-for="[label, value] in fields" :key="label" class="gis-popup-row">
                  <dt>{{ label }}</dt>
                  <dd>{{ formatAttribute(value) }}</dd>
                </div>
              </dl>
              <section v-if="selected" class="mt-2">
                <h3 class="text-sm font-semibold">Komoditas buah</h3>
                <ul v-if="fruitItems.length" class="mt-2 flex flex-wrap gap-1.5">
                  <li v-for="{ name, url, source } in fruitItems" :key="name" class="text-sm capitalize">
                    <a v-if="url" :href="source" target="_blank" :aria-label="`Sumber foto ${name}`" class="block w-20">
                      <img :src="url" alt="" loading="lazy" class="aspect-[4/3] w-full rounded-lg object-cover" />
                      {{ name }}
                    </a>
                    <span v-else class="block rounded-full bg-surface-container-high px-2.5 py-1">{{ name }}</span>
                  </li>
                </ul>
                <p v-else-if="!loading && !failed" class="mt-1 text-sm text-on-surface-variant">Belum tercatat.</p>
              </section>
              <section :class="selected ? 'mt-4' : 'mt-2'">
                <h3 class="text-sm font-semibold">{{ selected ? 'Komoditas pertanian & perkebunan' : 'Komoditas' }}</h3>
                <ul v-if="cropItems.length" class="mt-2 grid grid-cols-3 gap-1.5">
                  <li v-for="{ name, amount, url, source } in cropItems" :key="name" class="text-sm capitalize">
                    <a v-if="url" :href="source" target="_blank" :aria-label="`Sumber foto ${name}`" class="block">
                      <img :src="url" alt="" loading="lazy" class="aspect-[4/3] w-full rounded-lg object-cover" />
                      <span class="block">{{ name }}</span>
                      <span v-if="amount" class="block text-xs normal-case text-on-surface-variant tabular-nums">{{ amount }}</span>
                    </a>
                    <span v-else class="block rounded-full bg-surface-container-high px-2.5 py-1">{{ name }}{{ amount ? ` (${amount})` : '' }}</span>
                  </li>
                </ul>
                <p v-else-if="!loading && !failed" class="mt-1 text-sm text-on-surface-variant">Belum tercatat.</p>
              </section>
              <section v-for="{ title, items } in groups" :key="title" class="mt-5">
                <h3 class="text-sm font-semibold">{{ title }}</h3>
                <ul class="mt-1">
                  <li v-for="item in items" :key="item.id">
                    <Button variant="text" type="button" class="h-auto min-h-10 w-full justify-start whitespace-normal rounded-lg px-2 py-2 text-left text-sm" @click="item.select()">
                      <template #leading
                        ><span aria-hidden="true"><Icon name="map-pin" /></span
                      ></template>
                      {{ item.title }}
                    </Button>
                  </li>
                </ul>
              </section>
            </div>
          </div>
        </div>
      </div>
    </Transition>
    <div class="profile-toolbar-blur lg:hidden" aria-hidden="true" />
  </aside>
</template>

<style scoped>
@reference "../../assets/main.css";
.kalongan-profile {
  position: absolute;
  z-index: 498;
  display: flex;
  flex-direction: column;
  bottom: 0;
  inset-inline: 0;
  border-radius: 1.5rem 1.5rem 0 0;
  overflow: hidden;
  @apply bg-surface-container;
  --profile-controls-clearance: calc(var(--map-controls-bottom) + var(--map-profile-clearance, 10rem) + var(--map-keyboard-offset, 0px));
}
.profile-toolbar-blur {
  position: absolute;
  z-index: 1;
  pointer-events: none;
  inset: auto 0 0;
  height: calc(var(--profile-controls-clearance) + 1.5rem);
}
.profile-toolbar-blur::before,
.profile-toolbar-blur::after {
  content: '';
  position: absolute;
  inset: 0;
}
.profile-toolbar-blur::before {
  backdrop-filter: blur(6px);
  mask-image: linear-gradient(transparent, black 70%);
}
.profile-toolbar-blur::after {
  @apply bg-surface-container/[55%];
  backdrop-filter: blur(14px);
  mask-image: linear-gradient(transparent 15%, black);
}
.profile-page-enter-active {
  transition: opacity 240ms cubic-bezier(0.2, 0, 0, 1);
}
.profile-page-leave-active {
  pointer-events: none;
  transition: opacity 100ms cubic-bezier(0.3, 0, 0.8, 0.15);
}
.profile-page-enter-from,
.profile-page-leave-to {
  opacity: 0;
}
.profile-content {
  padding-bottom: 1rem;
}
@media (max-width: 1023px) {
  .kalongan-profile {
    --profile-compact: calc(1.5rem + var(--profile-summary-height, 8.5rem) + var(--profile-controls-clearance));
    --profile-expanded: min(calc(var(--profile-compact) + var(--profile-details-height) + 1rem), max(var(--profile-compact), 84dvh));
    height: var(--profile-switch-height, clamp(0px, var(--profile-drag-height, var(--profile-snap, var(--profile-compact))), var(--profile-expanded)));
    max-height: calc(100dvh - 7.5rem - env(safe-area-inset-top, 0px));
    transition: height 280ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .profile-page {
    scroll-padding-bottom: var(--profile-controls-clearance);
  }
  .profile-content {
    padding-bottom: calc(var(--profile-controls-clearance) + 1rem);
  }
  .profile-content-compact {
    height: var(--profile-controls-clearance);
    padding-bottom: 0;
    overflow: hidden;
  }
  .profile-expanded {
    --profile-snap: var(--profile-expanded);
  }
  .profile-dragging {
    transition: none;
  }
}
@media (min-width: 1024px) {
  .kalongan-profile {
    top: 6rem;
    bottom: auto;
    left: var(--map-controls-left);
    right: auto;
    width: 21rem;
    max-height: calc(100% - 14rem);
    border-radius: 1rem;
  }
}
@media (prefers-reduced-motion: reduce) {
  .profile-page-enter-active,
  .profile-page-leave-active {
    transition: none;
  }
  .kalongan-profile {
    transition: none;
  }
}
</style>

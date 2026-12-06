<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { breakpointsTailwind, useBreakpoints, useElementSize } from '@vueuse/core'
import Button from '@southneuhof/loom/components/base/Button.vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import type { Feature } from 'geojson'

type Facility = { code: 'posyandu' | 'puskesmas'; name: string; feature: Feature }

const props = defineProps<{
  dusun: string[]
  selected?: string
  population?: number
  households?: number
  fruits: string[]
  facilities: Facility[]
  loading: boolean
  failed: boolean
}>()
const emit = defineEmits<{
  close: []
  overview: []
  select: [name: string]
  facility: [facility: Facility]
  retry: []
}>()
const expanded = ref(false)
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

function startDrag(event: TouchEvent) {
  if (!mobile.value || event.touches.length !== 1 || !sheet.value) return
  const touch = event.touches[0]
  const scrollable = event.target instanceof Node && Boolean(content.value?.contains(event.target))
  drag = { id: touch.identifier, x: touch.clientX, y: touch.clientY, height: sheet.value.offsetHeight, scrollable }
}

function moveDrag(event: TouchEvent) {
  if (!drag) return
  const touch = Array.from(event.changedTouches).find(({ identifier }) => identifier === drag?.id)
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

function finishDrag(event: TouchEvent) {
  if (!drag || !Array.from(event.changedTouches).some(({ identifier }) => identifier === drag?.id)) return
  const distance = (dragHeight.value ?? drag.height) - drag.height
  drag = undefined
  if (event.type === 'touchend' && Math.abs(distance) >= 32) {
    if (distance < 0 && !expanded.value) {
      emit('close')
      return
    }
    expanded.value = distance > 0
  }
  dragHeight.value = undefined
}
const title = ref<HTMLHeadingElement>()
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

async function enterProfile(element: Element, done: () => void) {
  await nextTick()
  if (summary.value && details.value) {
    summaryHeight.value = summary.value.getBoundingClientRect().height
    detailsHeight.value = details.value.getBoundingClientRect().height
  }
  const container = sheet.value
  switchHeight.value = undefined
  await nextTick()
  if (container && mobile.value) {
    while (element.isConnected && element.classList.contains('profile-page-enter-active')) {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
      const resizing = container.getAnimations().filter((animation) => 'transitionProperty' in animation && animation.transitionProperty === 'height' && animation.playState === 'running')
      if (!resizing.length) break
      await Promise.allSettled(resizing.map((animation) => animation.finished))
    }
  }
  if (!element.isConnected || !element.classList.contains('profile-page-enter-active')) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    done()
    return
  }
  const fade = element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'cubic-bezier(0, 0, 0, 1)', fill: 'both' })
  await Promise.allSettled([fade.finished])
  done()
  fade.cancel()
}

function cancelProfileEnter(element: Element) {
  for (const animation of element.getAnimations()) animation.cancel()
}

function finishProfileSwitch() {
  if (focusOverview && !props.selected) title.value?.focus({ preventScroll: true })
  focusOverview = false
}
const number = new Intl.NumberFormat('id-ID')
const stats = computed(() =>
  props.selected
    ? [
        { label: 'Penduduk', value: props.population, unit: 'jiwa' },
        { label: 'Kepala keluarga', value: props.households, unit: 'KK' },
      ]
    : [
        { label: 'Dusun terpetakan', value: props.dusun.length || undefined, unit: 'dusun' },
        { label: 'Fasilitas kesehatan terpetakan', value: props.loading || props.failed ? undefined : props.facilities.length, unit: 'lokasi' },
      ]
)
watch(expanded, () => {
  if (content.value) content.value.scrollTop = 0
})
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
    <Button
      type="button"
      kind="icon"
      variant="standard"
      class="profile-grip h-6 w-full shrink-0 lg:hidden"
      :ariaLabel="expanded ? 'Ringkas profil' : 'Perluas profil'"
      v-bind="{ 'aria-expanded': expanded, 'aria-controls': 'kalongan-profile-content' }"
      @click="expanded = !expanded"
    >
      <template #icon><span class="profile-grip-mark" /></template>
    </Button>
    <Transition name="profile-page" mode="out-in" @before-leave="leaveProfile" @enter="enterProfile" @enter-cancelled="cancelProfileEnter" @after-enter="finishProfileSwitch">
      <div :key="selected ?? ''" class="profile-page flex min-h-0 flex-1 flex-col">
        <div ref="summary" class="shrink-0">
          <header class="flex items-center gap-1 px-4 pt-3">
            <Button v-if="selected" type="button" kind="icon" variant="standard" ariaLabel="Kembali ke Kalongan" class="-ml-2 shrink-0" @click="goBack">
              <template #icon><Icon name="arrow-left" /></template>
            </Button>
            <h2 id="kalongan-profile-title" ref="title" tabindex="-1" class="relative min-w-0 text-xl font-semibold leading-tight tracking-tight" aria-live="polite">
              <span class="block">{{ selected ? `Dusun ${selected.toLocaleLowerCase('id').replace(/(^|\s)\S/g, (letter) => letter.toLocaleUpperCase('id'))}` : 'Tentang Kalongan' }}</span>
            </h2>
            <div class="ml-auto flex shrink-0 items-center gap-1">
              <Button type="button" kind="icon" variant="standard" ariaLabel="Tutup profil" class="hidden lg:inline-flex" @click="emit('close')">
                <template #icon><Icon name="close" /></template>
              </Button>
            </div>
          </header>
          <div class="relative" aria-live="polite">
            <div class="px-4 pb-4 pt-1">
              <p v-if="!selected" class="mt-2 text-sm leading-relaxed">Kalongan adalah desa di Kecamatan Ungaran Timur, Kabupaten Semarang.</p>
              <dl v-if="stats.some(({ value }) => value !== undefined)" class="mt-3 grid grid-cols-2 gap-3">
                <div v-for="{ label, value, unit } in stats.filter(({ value }) => value !== undefined)" :key="label">
                  <dt class="text-xs text-on-surface-variant">{{ label }}</dt>
                  <dd class="mt-0.5 text-xl font-semibold tabular-nums">
                    {{ number.format(value ?? 0) }} <span class="text-xs font-normal">{{ unit }}</span>
                  </dd>
                </div>
              </dl>
              <p v-else-if="!loading && selected" class="mt-2 text-sm text-on-surface-variant">Data penduduk belum tersedia.</p>
            </div>
          </div>
        </div>
        <div
          id="kalongan-profile-content"
          ref="content"
          class="profile-content min-h-0 overflow-y-auto overscroll-contain px-4"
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
                <h3 class="mb-2 text-sm font-semibold">Jelajahi dusun</h3>
                <ul class="grid grid-cols-2 gap-x-1">
                  <li v-for="name in dusun" :key="name">
                    <Button variant="text" type="button" class="w-full justify-start rounded-lg px-2 text-left text-sm capitalize" @click="emit('select', name)">
                      {{ name.toLocaleLowerCase('id') }}
                    </Button>
                  </li>
                </ul>
              </section>
              <section v-if="selected" class="mt-2">
                <h3 class="text-sm font-semibold">Komoditas buah</h3>
                <ul v-if="fruits.length" class="mt-2 flex flex-wrap gap-1.5">
                  <li v-for="fruit in fruits" :key="fruit" class="rounded-full bg-surface-container-high px-2.5 py-1 text-sm capitalize">{{ fruit }}</li>
                </ul>
                <p v-else-if="!loading && !failed" class="mt-1 text-sm text-on-surface-variant">Belum tercatat dalam data Progeo.</p>
              </section>
              <section v-if="selected" class="mt-5">
                <h3 class="text-sm font-semibold">Fasilitas kesehatan terpetakan</h3>
                <ul v-if="facilities.length" class="mt-1">
                  <li v-for="facility in facilities" :key="facility.name">
                    <Button variant="text" type="button" class="h-auto min-h-10 w-full justify-start rounded-lg px-2 py-2 text-left text-sm" @click="emit('facility', facility)">
                      <template #icon
                        ><span aria-hidden="true"><Icon name="map-pin" /></span
                      ></template>
                      {{ facility.name }}
                    </Button>
                  </li>
                </ul>
                <p v-else-if="!loading && !failed" class="mt-1 text-sm text-on-surface-variant">Belum ada fasilitas terpetakan di batas dusun ini.</p>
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
  --profile-controls-clearance: calc(var(--map-controls-bottom) + var(--map-profile-clearance, 6rem) + var(--map-keyboard-offset, 0px));
}
.profile-grip {
  touch-action: none;
  cursor: ns-resize;
}
.profile-grip::after {
  display: none;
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
.profile-grip :deep(.profile-grip-mark) {
  width: 2.5rem;
  height: 0.25rem;
  border-radius: 999px;
  background: currentColor;
  opacity: 0.35;
}
.profile-page-enter-active {
  pointer-events: none;
  opacity: 0;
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
    max-height: 100dvh;
    transition: height 280ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .profile-content {
    flex: 1;
    padding-bottom: calc(var(--profile-controls-clearance) + 1rem);
  }
  .profile-content-compact {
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
    max-height: calc(100dvh - 10rem);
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

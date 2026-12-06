<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useElementSize } from '@vueuse/core'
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
let drag: { pointer: number; y: number; height: number } | undefined

function startDrag(event: PointerEvent) {
  if (!event.isPrimary || event.button !== 0 || !sheet.value || !(event.currentTarget instanceof HTMLElement)) return
  drag = { pointer: event.pointerId, y: event.clientY, height: sheet.value.offsetHeight }
  event.currentTarget.setPointerCapture(event.pointerId)
}

function moveDrag(event: PointerEvent) {
  if (drag?.pointer !== event.pointerId) return
  dragHeight.value = drag.height + drag.y - event.clientY
}

function finishDrag(event: PointerEvent) {
  if (drag?.pointer !== event.pointerId) return
  const distance = drag.y - event.clientY
  if (event.type === 'pointerup' && Math.abs(distance) >= 32) expanded.value = distance > 0
  drag = undefined
  dragHeight.value = undefined
}
const content = ref<HTMLElement>()
const title = ref<HTMLHeadingElement>()
async function goBack() {
  emit('overview')
  await nextTick()
  title.value?.focus({ preventScroll: true })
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
watch(
  () => props.selected,
  () => {
    if (content.value) content.value.scrollTop = 0
  }
)
</script>

<template>
  <aside
    id="kalongan-profile"
    ref="sheet"
    class="kalongan-profile bg-surface-container text-on-surface shadow-xl"
    :class="{ 'profile-expanded': expanded, 'profile-dragging': dragHeight !== undefined }"
    :style="{ '--profile-summary-height': summaryHeight ? `${summaryHeight}px` : undefined, '--profile-drag-height': dragHeight === undefined ? undefined : `${dragHeight}px` }"
    aria-labelledby="kalongan-profile-title"
  >
    <div ref="summary" class="shrink-0">
      <div class="profile-grip grid lg:hidden" aria-hidden="true" @pointerdown="startDrag" @pointermove="moveDrag" @pointerup="finishDrag" @pointercancel="finishDrag" @lostpointercapture="finishDrag">
        <span />
      </div>
      <header class="flex items-center gap-1 px-4 pt-3">
        <Button v-if="selected" type="button" kind="icon" variant="standard" ariaLabel="Kembali ke Kalongan" class="-ml-2 shrink-0" @click="goBack">
          <template #icon><Icon name="arrow-left" /></template>
        </Button>
        <h2 id="kalongan-profile-title" ref="title" tabindex="-1" class="min-w-0 text-xl font-semibold leading-tight tracking-tight" aria-live="polite">
          {{ selected ? `Dusun ${selected.toLocaleLowerCase('id').replace(/(^|\s)\S/g, (letter) => letter.toLocaleUpperCase('id'))}` : 'Tentang Kalongan' }}
        </h2>
        <div class="ml-auto flex shrink-0 items-center gap-1">
          <Button
            type="button"
            kind="icon"
            variant="standard"
            class="lg:hidden"
            :ariaLabel="expanded ? 'Ringkas profil' : 'Perluas profil'"
            v-bind="{ 'aria-expanded': expanded, 'aria-controls': 'kalongan-profile-content' }"
            @click="expanded = !expanded"
          >
            <template #icon><Icon :name="expanded ? 'arrow-down-s' : 'arrow-up-s'" /></template>
          </Button>
          <Button type="button" kind="icon" variant="standard" ariaLabel="Tutup profil" @click="emit('close')">
            <template #icon><Icon name="close" /></template>
          </Button>
        </div>
      </header>
      <div class="px-4 pb-4 pt-1" aria-live="polite">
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
    <div id="kalongan-profile-content" ref="content" class="profile-content min-h-0 overflow-y-auto overscroll-contain px-4" :class="expanded ? 'block' : 'hidden lg:block'">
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
  --profile-controls-clearance: calc(var(--map-controls-bottom) + var(--map-profile-clearance, 6rem) + var(--map-keyboard-offset, 0px));
}
.profile-grip {
  place-items: center;
  height: 1.5rem;
  touch-action: none;
  cursor: ns-resize;
}
.profile-grip span {
  width: 2.5rem;
  height: 0.25rem;
  border-radius: 999px;
  background: currentColor;
  opacity: 0.35;
}
.profile-content {
  padding-bottom: 1rem;
}
@media (max-width: 1023px) {
  .kalongan-profile {
    --profile-compact: calc(var(--profile-summary-height, 10rem) + var(--profile-controls-clearance));
    --profile-expanded: max(var(--profile-compact), 84dvh);
    height: clamp(var(--profile-compact), var(--profile-drag-height, var(--profile-snap, var(--profile-compact))), var(--profile-expanded));
    max-height: 100dvh;
    transition: height 280ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .profile-content {
    flex: 1;
    padding-bottom: calc(var(--profile-controls-clearance) + 1rem);
  }
  .profile-expanded {
    --profile-snap: var(--profile-expanded);
  }
  .profile-dragging {
    transition: none;
  }
  .profile-dragging .profile-content {
    display: block;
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
  .kalongan-profile {
    transition: none;
  }
}
</style>

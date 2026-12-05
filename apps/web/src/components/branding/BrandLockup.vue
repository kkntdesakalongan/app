<script setup lang="ts">
import { computed } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import logoDesaKalongan from '@/assets/branding/logo-desa-kalongan.png'
import logoUndip from '@/assets/branding/logo-undip.png'
import logoKkn from '@/assets/corporate/assets/app-logo.svg'

const props = withDefaults(
  defineProps<{
    compact?: boolean
    showTitle?: boolean
    surface?: 'map' | 'solid'
    to?: RouteLocationRaw | null
    titleTag?: 'h1' | 'span' | 'p'
  }>(),
  {
    compact: false,
    showTitle: true,
    surface: 'solid',
    to: null,
    titleTag: 'h1',
  }
)

const [DefineLockupBody, LockupBody] = createReusableTemplate()

const containerClass = computed(() => [
  'inline-flex max-w-full min-w-0 items-center',
  props.compact ? 'gap-1.5 sm:gap-2' : 'gap-2 sm:gap-2.5',
  props.surface === 'map'
    ? props.compact
      ? 'rounded-full border border-outline/25 bg-surface-container-low/95 px-2 py-1 text-on-surface shadow-sm backdrop-blur-md [@media(prefers-reduced-transparency:reduce)]:bg-surface-container-low sm:px-2.5 sm:py-1.5'
      : 'rounded-full border border-outline/25 bg-surface-container-low/95 px-2 py-1 text-on-surface shadow-sm backdrop-blur-md [@media(prefers-reduced-transparency:reduce)]:bg-surface-container-low max-[379px]:px-1.5 sm:px-3 sm:py-1.5'
    : 'text-on-surface',
  props.to ? 'transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary' : '',
  props.to && props.surface === 'solid' ? 'rounded-xl' : '',
])

const logoRowClass = computed(() => ['flex shrink-0 items-center', props.compact ? 'gap-1 sm:gap-1.5' : 'gap-1.5 max-[379px]:gap-1 xl:gap-2'])

const roundLogoClass = computed(() => (props.compact ? 'h-6 w-auto shrink-0 object-contain sm:h-7' : 'h-6 w-auto shrink-0 object-contain sm:h-7 xl:h-8'))

const shieldLogoClass = computed(() => (props.compact ? '-mx-0.5 h-[1.6875rem] w-auto shrink-0 object-contain sm:h-8' : '-mx-0.5 h-[1.6875rem] w-auto shrink-0 object-contain sm:h-8 xl:h-9'))
</script>

<template>
  <DefineLockupBody>
    <span :class="logoRowClass">
      <img :src="logoDesaKalongan" alt="Logo Desa Kalongan" width="447" height="447" decoding="async" :class="roundLogoClass" />
      <img :src="logoUndip" alt="Logo Universitas Diponegoro" width="500" height="500" decoding="async" :class="shieldLogoClass" />
      <img :src="logoKkn" alt="Logo KKN" width="786" height="786" decoding="async" :class="roundLogoClass" />
    </span>
    <template v-if="showTitle">
      <span aria-hidden="true" class="hidden h-7 w-px shrink-0 bg-outline/25 sm:block" />
      <div class="sr-only sm:not-sr-only sm:flex sm:min-w-0 sm:flex-col sm:justify-center">
        <component :is="titleTag" class="whitespace-nowrap text-sm font-semibold leading-tight tracking-tight text-on-surface">Kalongan WebGIS</component>
        <span class="whitespace-nowrap text-[11px] font-medium leading-tight text-on-surface-variant">Desa Kalongan</span>
      </div>
    </template>
  </DefineLockupBody>

  <RouterLink v-if="to" :to="to" :class="containerClass">
    <LockupBody />
  </RouterLink>
  <div v-else :class="containerClass">
    <LockupBody />
  </div>
</template>

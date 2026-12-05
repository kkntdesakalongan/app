<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef } from 'vue'
import { RouterLink } from 'vue-router'
import Button from '@southneuhof/loom/components/base/Button.vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import LocationMap from '@/components/maps/LocationMap.vue'
import MapWelcome from '@/components/maps/MapWelcome.vue'
import { identityStatus, loadIdentity } from '@/framework/identity'
import villageLogo from '@/assets/branding/logo-desa-kalongan.png'

definePage({ meta: { fullBleed: true } })

const welcomeOpen = ref(true)
const mapHeading = useTemplateRef<HTMLHeadingElement>('mapHeading')

const accessAction = computed(() =>
  identityStatus.value === 'authenticated'
    ? ({ to: { name: 'dashboard' }, label: 'Admin', icon: 'admin', variant: 'tonal' } as const)
    : ({ to: { name: 'auth-login' }, label: 'Masuk', icon: 'login-box', variant: 'text' } as const)
)

onMounted(() => {
  void loadIdentity().catch(() => undefined)
})

function focusMapHeading() {
  mapHeading.value?.focus({ preventScroll: true })
}
</script>

<template>
  <LocationMap public-map>
    <h1 ref="mapHeading" tabindex="-1" class="text-xl font-semibold tracking-tight focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
      <img :src="villageLogo" alt="Desa Kalongan" class="size-12 object-contain lg:hidden" width="48" height="48" />
      <span class="hidden lg:inline">WebGIS</span>
    </h1>
    <template #actions>
      <RouterLink :to="accessAction.to" custom v-slot="{ href, navigate }">
        <Button :variant="accessAction.variant" :href="href" :class="accessAction.variant === 'text' ? 'map-sign-in' : 'map-access'" @click="navigate">
          <template #icon
            ><span aria-hidden="true" :class="{ 'map-sign-in-icon': accessAction.variant === 'text' }"><Icon :name="accessAction.icon" /></span
          ></template>
          <span class="map-access-label">{{ accessAction.label }}</span>
        </Button>
      </RouterLink>
      <Button variant="filled" href="/create-report" class="map-report">
        <template #icon
          ><span aria-hidden="true"><Icon name="alarm-warning" /></span
        ></template>
        Buat Laporan
      </Button>
    </template>
  </LocationMap>
  <MapWelcome v-model:open="welcomeOpen" @closed="focusMapHeading" />
</template>

<style scoped>
.map-access,
.map-sign-in {
  padding-inline: 0.75rem;
}
.map-sign-in > :deep(span:has(> .map-sign-in-icon)) {
  @apply lg:hidden;
}
@media (max-width: 1023.98px) {
  .map-access,
  .map-sign-in,
  .map-report {
    min-height: 3rem;
  }
  .map-sign-in {
    gap: 0.375rem;
  }
}
@media (max-width: 480px) {
  .map-report {
    padding-inline: 0.75rem;
  }
}
@media (max-width: 423px) {
  .map-toolbar:has(.map-location-warning) .map-access {
    @apply w-12 min-w-12 gap-0 px-0;
  }
  .map-toolbar:has(.map-location-warning) .map-access-label {
    @apply sr-only;
  }
}
@media (max-width: 379px) {
  .map-sign-in {
    padding-inline: 0.375rem;
  }
  .map-access {
    width: 3rem;
    min-width: 3rem;
    gap: 0;
    padding-inline: 0;
  }
  .map-access .map-access-label {
    @apply sr-only;
  }
  .map-report {
    padding-inline: 0.5rem;
  }
}
</style>

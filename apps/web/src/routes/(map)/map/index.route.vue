<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef } from 'vue'
import { useSessionStorage } from '@vueuse/core'
import { RouterLink } from 'vue-router'
import Button from '@southneuhof/loom/components/base/Button.vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import LocationMap from '@/components/maps/LocationMap.vue'
import MapWelcome from '@/components/maps/MapWelcome.vue'
import { identityStatus, loadIdentity } from '@/framework/identity'
import logo from '@/assets/corporate/assets/app-logo.svg'

definePage({ meta: { fullBleed: true } })

const welcomeShown = useSessionStorage('kalongan-map-welcome-shown', false)
const welcomeOpen = ref(!welcomeShown.value)
welcomeShown.value = true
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
    <h1 ref="mapHeading" tabindex="-1" class="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
      <img :src="logo" alt="Kalongan WebGIS" class="map-header-logo size-12 object-contain brightness-0 dark:invert" width="48" height="48" />
    </h1>
    <template #actions>
      <RouterLink :to="accessAction.to" custom v-slot="{ href, navigate }">
        <Button :variant="accessAction.variant" :href="href" :class="accessAction.variant === 'text' ? 'map-sign-in' : 'map-access'" @click="navigate">
          <template #icon
            ><span aria-hidden="true"><Icon :name="accessAction.icon" /></span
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
@media (max-width: 480px) {
  .map-report {
    padding-inline: 0.75rem;
  }
}
@media (max-width: 423px) {
  .map-toolbar:has(.map-location-warning) .map-access {
    @apply w-10 min-w-10 gap-0 px-0;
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
    width: 2.5rem;
    min-width: 2.5rem;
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

<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef } from 'vue'
import { useSessionStorage } from '@vueuse/core'
import { useLink } from 'vue-router'
import Button from '@southneuhof/loom/components/base/Button.vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import LocationMap from '@/components/maps/LocationMap.vue'
import MapWelcome from '@/components/maps/MapWelcome.vue'
import { identityStatus, loadIdentity } from '@/framework/identity'
import logo from '@/assets/corporate/assets/app-logo.svg'

const { dashboard = false } = defineProps<{ dashboard?: boolean }>()

const welcomeShown = useSessionStorage('kalongan-map-welcome-shown', false)
const welcomeOpen = ref(!dashboard && !welcomeShown.value)
if (!dashboard) welcomeShown.value = true
const mapHeading = useTemplateRef<HTMLHeadingElement>('mapHeading')

const accessAction = computed(() =>
  identityStatus.value === 'authenticated' ? ({ to: { name: 'dashboard' }, label: 'Admin', icon: 'admin' } as const) : ({ to: { name: 'auth-login' }, label: 'Masuk', icon: 'login-box' } as const)
)

const { href: accessHref, navigate: navigateToAccess } = useLink({ to: computed(() => accessAction.value.to) })

onMounted(() => {
  if (!dashboard) void loadIdentity().catch(() => undefined)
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
      <Button v-if="!dashboard" variant="text" :href="accessHref" class="map-access" @click="navigateToAccess">
        <template #icon
          ><span aria-hidden="true"><Icon :name="accessAction.icon" /></span
        ></template>
        {{ accessAction.label }}
      </Button>
      <Button variant="filled" :href="dashboard ? '/create-report?from=dashboard' : '/create-report'" class="map-report">
        <template #icon
          ><span aria-hidden="true"><Icon name="alarm-warning" /></span
        ></template>
        Buat Laporan
      </Button>
    </template>
  </LocationMap>
  <MapWelcome v-if="!dashboard" v-model:open="welcomeOpen" @closed="focusMapHeading" />
</template>

<style scoped>
.map-access {
  padding-inline: 0.75rem;
}
@media (max-width: 480px) {
  .map-report {
    padding-inline: 0.75rem;
  }
}
@media (max-width: 379px) {
  .map-access {
    padding-inline: 0.375rem;
  }
  .map-report {
    padding-inline: 0.5rem;
  }
}
</style>

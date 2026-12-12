<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef } from 'vue'
import { useSessionStorage } from '@vueuse/core'
import { useLink } from 'vue-router'
import { Button } from '@southneuhof/loom-m3-vue'
import { Icon } from '@southneuhof/loom'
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
</script>

<template>
  <LocationMap>
    <h1 ref="mapHeading" tabindex="-1" class="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
      <img :src="logo" alt="Kalongan WebGIS" class="map-header-logo size-12 object-contain brightness-0 dark:invert" width="48" height="48" />
    </h1>
    <template #actions>
      <Button v-if="!dashboard" variant="text" :href="accessHref" class="map-access" @click="navigateToAccess">
        <template #leading><Icon :name="accessAction.icon" /></template>
        {{ accessAction.label }}
      </Button>
      <Button variant="filled" :href="dashboard ? '/create-report?from=dashboard' : '/create-report'" class="map-report">
        <template #leading><Icon name="alarm-warning" /></template>
        Buat Laporan
      </Button>
    </template>
  </LocationMap>
  <MapWelcome v-if="!dashboard" v-model:open="welcomeOpen" @closed="mapHeading?.focus({ preventScroll: true })" />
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

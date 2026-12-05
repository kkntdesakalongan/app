<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import LocationMap from '@/components/maps/LocationMap.vue'

definePage({ meta: { fullBleed: true } })

const route = useRoute()

function firstQueryValue(value: unknown): string | undefined {
  if (typeof value === 'string') return value.trim() || undefined
  if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item === 'string' && item.trim()) return item.trim()
    }
  }
  return undefined
}

const initialPreset = computed(() => firstQueryValue(route.query.preset))
const initialLayers = computed(() => {
  const raw = route.query.layers
  const parts = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : []
  return parts
    .flatMap((entry) => (typeof entry === 'string' ? entry.split(',') : []))
    .map((entry) => entry.trim())
    .filter(Boolean)
})
</script>

<template>
  <LocationMap :initial-preset="initialPreset" :initial-layers="initialLayers" />
</template>

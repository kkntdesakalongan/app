<script setup lang="ts">
import type { Coordinate } from '@southneuhof/loom'
import { LocationInput } from '@southneuhof/loom/inputs/location'
import { locationOperations } from '@/framework/adapters/location'

defineProps<{ value?: Coordinate | null }>()
</script>

<template>
  <LocationInput v-if="value" :model-value="value" map-provider="openstreetmap" :operations="locationOperations" disabled />
  <span v-else>-</span>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { PageHeader, type Coordinate } from '@southneuhof/loom'
import { LocationInput } from '@southneuhof/loom/inputs/location'
import { locationOperations } from '@/framework/adapters/location'

const location = ref<Coordinate | null | undefined>(null)
</script>

<template>
  <div class="flex flex-col gap-2">
    <PageHeader title="Pratinjau peta" />
    <LocationInput v-model="location" label="Lokasi" map-provider="openstreetmap" :operations="locationOperations" />
  </div>
</template>

<script setup lang="ts">
import KalonganMapView from '@/components/maps/KalonganMapView.vue'
</script>

<template>
  <KalonganMapView dashboard />
</template>

<style>
.authenticated-shell main > div:has(> .location-map) {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
@media (max-width: 1023px) {
  .authenticated-shell main:has(.location-map) {
    position: relative;
    height: var(--app-content-height);
    padding: 0;
  }
}
</style>

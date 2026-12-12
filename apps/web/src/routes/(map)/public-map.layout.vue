<script setup lang="ts">
import AppRouterView from '@/components/routing/AppRouterView.vue'
</script>
<template>
  <main class="public-map-viewport fixed inset-0 h-dvh w-full"><AppRouterView /></main>
</template>

<style>
html:has(.public-map-viewport),
body:has(.public-map-viewport) {
  overflow: hidden;
}
.public-map-viewport > div {
  height: 100%;
}
</style>

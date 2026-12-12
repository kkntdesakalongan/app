<script setup lang="ts">
import { ListView } from '@southneuhof/loom'
import { resource } from './map-pins.resource'
</script>
<template><ListView :resource="resource" title="Pin Peta" /></template>

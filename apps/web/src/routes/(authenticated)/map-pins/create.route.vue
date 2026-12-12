<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import { resource } from './map-pins.resource'
</script>
<template><FormView :resource="resource" mode="create" title="Create location" /></template>

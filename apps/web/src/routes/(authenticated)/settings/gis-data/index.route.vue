<script setup lang="ts">
import { ListView } from '@southneuhof/loom'
import { resource } from './gis-data.resource'
</script>
<template><ListView :resource="resource" title="Data GIS" /></template>

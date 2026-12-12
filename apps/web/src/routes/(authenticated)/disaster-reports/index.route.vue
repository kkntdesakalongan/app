<script setup lang="ts">
import { ListView } from '@southneuhof/loom'
import { resource } from './disaster-reports.resource'
</script>
<template><ListView :resource="resource" title="Laporan Bencana" /></template>

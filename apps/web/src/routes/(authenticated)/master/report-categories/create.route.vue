<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import { resource } from './report-categories.resource'
</script>
<template><FormView :resource="resource" mode="create" title="Tambah Kategori Laporan" /></template>

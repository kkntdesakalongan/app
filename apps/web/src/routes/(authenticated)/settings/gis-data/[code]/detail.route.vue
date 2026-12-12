<script setup lang="ts">
import { DetailView } from '@southneuhof/loom'
import { useRoute } from 'vue-router'
import { resource } from '../gis-data.resource'

const route = useRoute('settings-gis-data-detail')
</script>

<template>
  <DetailView :resource="resource" :id="route.params.code" title="Data GIS" :action-labels="{ edit: 'Unggah berkas' }" />
</template>

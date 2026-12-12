<script setup lang="ts">
import { useRoute } from 'vue-router'
import { DetailView, ImagePreview } from '@southneuhof/loom'
import { resource } from '../disaster-reports.resource'
const route = useRoute('disaster-reports-detail')
</script>
<template>
  <DetailView :resource="resource" :id="route.params.id" title="Disaster report">
    <template #value:image="{ value }">
      <ImagePreview v-if="typeof value === 'string'" :image-u-r-l="value" :thumbnail-u-r-l="value" class="h-40 w-40" />
      <span v-else>-</span>
    </template>
  </DetailView>
</template>

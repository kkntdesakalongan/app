<script setup lang="ts">
import { ref } from 'vue'
import { useRoute } from 'vue-router'
import { toast } from 'vue-sonner'
import { DetailView, Icon } from '@southneuhof/loom'
import { Button } from '@southneuhof/loom-m3-vue'
import { downloadGisSource } from '../gis-data.actions'
import { resource } from '../gis-data.resource'

const route = useRoute('settings-gis-data-detail')
const downloading = ref(false)

async function handleDownload(code: string, filename: string | null) {
  downloading.value = true
  try {
    await downloadGisSource(code, filename)
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'Berkas sumber tidak dapat diunduh.')
  } finally {
    downloading.value = false
  }
}
</script>

<template>
  <DetailView :resource="resource" :id="route.params.code" title="Data GIS" :action-labels="{ edit: 'Unggah berkas' }">
    <template #header-actions="{ record }">
      <Button v-if="record?.sourceAvailable" type="button" variant="outlined" :disabled="downloading" @click="handleDownload(record.code, record.filename)">
        <template #leading><Icon name="download" size="base" /></template>
        Unduh berkas sumber
      </Button>
    </template>
  </DetailView>
</template>

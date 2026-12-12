<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import { useRoute } from 'vue-router'
import { resource } from '../gis-data.resource'

const route = useRoute('settings-gis-data-edit')
</script>

<template>
  <FormView :resource="resource" mode="edit" :id="route.params.code" :context="{ code: route.params.code }" title="Unggah Data GIS" />
</template>

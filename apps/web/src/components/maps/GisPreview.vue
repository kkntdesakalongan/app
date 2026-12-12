<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { gisStyle } from './gisStyles'
import { GisRasterTiles, type GisOverlay } from './gisRasterTiles'
const props = defineProps<{ overlay: GisOverlay; code: string }>()
const host = ref<HTMLElement>()
let map: L.Map | undefined
let layer: L.Layer | undefined
function render() {
  if (!map) return
  layer?.remove()
  const { overlay } = props
  if (overlay.kind === 'tiles') {
    layer = new GisRasterTiles(overlay.data).addTo(map)
    map.fitBounds(overlay.data.bounds, { padding: [20, 20] })
    return
  }
  const geometry = L.geoJSON(overlay.data, {
    style: (feature) => gisStyle(props.code, feature),
    pointToLayer: (feature, latlng) => L.circleMarker(latlng, { radius: feature.properties?.kind === 'tea' ? 9 : 7 }),
  }).addTo(map)
  layer = geometry
  if (geometry.getBounds().isValid()) map.fitBounds(geometry.getBounds(), { padding: [20, 20] })
}
onMounted(() => {
  if (!host.value) return
  map = L.map(host.value, { preferCanvas: true })
  L.tileLayer(import.meta.env.VITE_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap contributors', maxZoom: 19 }).addTo(map)
  render()
})
watch(() => props.overlay, render)
onBeforeUnmount(() => map?.remove())
</script>
<template><div ref="host" class="relative isolate h-80 w-full rounded-xl" aria-label="Pratinjau data GIS" /></template>

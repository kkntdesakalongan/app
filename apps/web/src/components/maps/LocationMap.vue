<script setup lang="ts">
import { CollapsibleContent, CollapsibleRoot, CollapsibleTrigger, DialogContent, DialogRoot, DialogTitle, DialogTrigger } from 'reka-ui'
import { Button, IconButton, Toolbar, ToolbarButton, Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from '@southneuhof/loom-m3-vue'
import { Icon, useCollection } from '@southneuhof/loom'
import { breakpointsTailwind, onClickOutside, useBreakpoints, useEventListener, usePermission, useSupported } from '@vueuse/core'
import { computed, nextTick, onMounted, onBeforeUnmount, ref, shallowRef, useId, watch, watchEffect } from 'vue'
import { motion, useReducedMotion, type $Transition } from 'motion-v'
import * as L from 'leaflet'
import type { Feature } from 'geojson'
import 'leaflet/dist/leaflet.css'
import { isGisTileDataset, isProgeoDataset, type GisDatasetCode } from '@kalongan/gis'
import { api } from '@/framework/api'
import { cropFilter, evacuationFilter, evacuationStyle, gisLegend, gisPane, gisStyle, isEvacuationLayer } from './gisStyles'
import GisLayerPicker from './GisLayerPicker.vue'
import KalonganProfile from './KalonganProfile.vue'
import { containsPosition, dusunName } from './kalonganProfile'
import MapSearch, { type MapSearchItem } from './MapSearch.vue'
import { gisLayers, pickerLayerIds, useGisLayers } from './useGisLayers'
import { GisRasterTiles } from './gisRasterTiles'
import { cropCommodities, cropFields, fruitNames, gisFeaturePopup, parseTonValue, progeoFields, progeoPopup, type CropCommodityItem } from './progeoPopups'
import type { EwsFilters } from './ewsFilters'
import { kalonganBoundingBox, useEwsStations, type EwsStation } from './useEwsStations'

const kalonganCenter = L.latLng(-7.13528, 110.44667)
const dusunLabelMinZoom = 13
const loadPins = api.collection('/public/map-pins')
const { records: pins, error, refresh } = useCollection(() => ({ load: loadPins, query: {} }))
const gis = useGisLayers()
const ewsFilters = ref<EwsFilters>({})
const { stations, state: ewsState, errorMessage: ewsError, retry: retryEws } = useEwsStations(ewsFilters)
const detectionFillId = useId()
const mobile = useBreakpoints(breakpointsTailwind).smaller('lg')
const layersOpen = ref(false)
const layersAnchor = ref<HTMLElement>()
const MotionPath = motion.path
const reducedMotion = useReducedMotion()
const layersIconTransition = computed<$Transition>(() => (reducedMotion.value ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 38, mass: 0.85 }))
const legendOpen = ref(!mobile.value)
const legendRoot = ref<InstanceType<typeof CollapsibleRoot>>()
const popupHost = shallowRef<HTMLElement>()
const canZoomIn = ref(false)
const canZoomOut = ref(false)
const host = ref<HTMLElement>()
const toolbar = ref<HTMLElement>()
const secondaryControls = ref<HTMLElement>()
const attribution = ref<HTMLElement>()
const keyboardOffset = ref(0)
const pinSearch = shallowRef<MapSearchItem[]>([])
const stationSearch = shallowRef<MapSearchItem[]>([])
const searchItems = computed(() => [
  ...Array.from(profileAreas.value, ([name, feature]): MapSearchItem => ({
    id: `gis:${name}`,
    title: name,
    detail: 'Dusun',
    keywords: `${feature.properties?.RW ?? ''} ${feature.properties?.BUAH ?? ''} ${cropCommodities(feature.properties)
      .map(({ name: crop }) => crop)
      .join(' ')}`,
    icon: 'community',
    select: () => {
      if (dusunName(feature)) {
        selectProfileDusun(name)
        if (profileOpen.value) return
      }
      const bounds = L.geoJSON(feature).getBounds()
      focusBounds(bounds, 17)
      showProfilePopup(bounds.getCenter(), progeoPopup('dusun-demografi', feature))
    },
  })),
  ...placeGroups.value.flatMap(({ items }) => items),
  ...pinSearch.value,
  ...stationSearch.value,
  ...gisLayers
    .filter((layer) => pickerLayerIds.has(layer.id) && gis.available.value.includes(layer.code))
    .map((layer): MapSearchItem => ({
      id: `layer:${layer.id}`,
      title: layer.label,
      detail: 'Lapisan peta',
      icon: 'stack',
      select: () => focusGisLayer(layer),
    })),
])
const profileOpen = ref(false)
const profileTrigger = ref<InstanceType<typeof IconButton | typeof Button>>()
const profile = ref<InstanceType<typeof KalonganProfile>>()
const profileDusun = ref<string>()
const placeCodes = ['posyandu', 'puskesmas', 'fasilitas-pendidikan', 'jalur-evakuasi'] as const
type PlaceCode = (typeof placeCodes)[number]
const dusunProfileCodes = ['dusun-demografi', 'dusun-komoditas', 'dusun-pertanian'] as const
const profileCodes = [...dusunProfileCodes, ...placeCodes] as const
const availableProfileCodes = computed(() => profileCodes.filter((code) => gis.available.value.includes(code)))
const profileLoading = computed(() => gis.loading.value || availableProfileCodes.value.some((code) => gis.loadingCodes.value.includes(code)))
const profileFailed = computed(() => !profileLoading.value && availableProfileCodes.value.some((code) => !gis.datasets[code]))
function profileFeatures(code: (typeof profileCodes)[number]): Feature[] {
  const overlay = gis.datasets[code]
  return overlay?.kind === 'geojson' ? overlay.data.features : []
}
const profileAreas = computed(() => {
  const areas = new Map<string, Feature>()
  for (const code of ['dusun-komoditas', 'dusun-pertanian', 'dusun-demografi'] as const) {
    for (const feature of profileFeatures(code)) {
      const name = feature.properties?.['NAMA DUSUN']
      if (typeof name !== 'string' || !name) continue
      const existing = areas.get(name)
      areas.set(name, existing && existing.properties?.Id === feature.properties?.Id ? { ...feature, properties: { ...existing.properties, ...feature.properties } } : feature)
    }
  }
  return areas
})
const profileNames = computed(() =>
  Array.from(profileAreas.value.values())
    .flatMap((feature) => dusunName(feature) ?? [])
    .sort((a, b) => a.localeCompare(b, 'id'))
)
const profileBoundary = computed(() => (profileDusun.value ? profileAreas.value.get(profileDusun.value) : undefined))
const tonFormatter = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 })
const profileCrops = computed<CropCommodityItem[]>(() => {
  if (profileDusun.value) return cropCommodities(profileBoundary.value?.properties)
  const features = profileFeatures('dusun-pertanian')
  if (!features.length) return []
  const items: CropCommodityItem[] = []
  for (const { key, name } of cropFields) {
    let total = 0
    for (const feature of features) total += parseTonValue(feature.properties?.[key])
    if (total > 0) items.push({ name, amount: `${tonFormatter.format(total)} ton` })
  }
  return items
})
const profileFields = computed(() => {
  const fields = { ...profileBoundary.value?.properties }
  delete fields.Id
  delete fields.BUAH
  for (const { key } of cropFields) delete fields[key]
  for (const field of ['KK', 'PENDUDUK']) if (profileNumber(field)) delete fields[field]
  return progeoFields(fields)
})
interface ProfilePlace extends MapSearchItem {
  position: L.LatLng
}
function namedPlaces(code: PlaceCode) {
  const places = new Map<string, ProfilePlace>()
  for (const feature of profileFeatures(code)) {
    const title = feature.properties?.Nama ?? feature.properties?.name
    if (!title || (code === 'jalur-evakuasi' && feature.geometry.type !== 'Point')) continue
    const point = code === 'jalur-evakuasi' ? evacuationStyle(feature) : gisLegend(code)[0]
    const detail = code === 'fasilitas-pendidikan' ? 'Fasilitas pendidikan' : (point?.label ?? '')
    const position = L.geoJSON(feature).getBounds().getCenter()
    places.set(title, {
      id: `gis:${code}:${title}`,
      title,
      detail,
      keywords: feature.properties?.Dusun,
      icon: point?.symbol === 'point' ? point.icon : 'school',
      position,
      select: () => {
        if (!map) return
        map.setView(position, Math.max(16, map.getZoom()), { animate: false })
        const popup = isProgeoDataset(code)
          ? progeoPopup(code, feature)
          : gisFeaturePopup(title, [code === 'fasilitas-pendidikan' && feature.properties?.vulnerabilityClass ? ['Kelas kerentanan', feature.properties.vulnerabilityClass] : ['Jenis', detail]])
        showProfilePopup(position, popup)
      },
    })
  }
  return [...places.values()]
}
const healthFacilities = computed(() => [...namedPlaces('posyandu'), ...namedPlaces('puskesmas')])
const placeGroups = computed(() => [
  { title: 'Fasilitas kesehatan', items: healthFacilities.value },
  { title: 'Fasilitas pendidikan', items: namedPlaces('fasilitas-pendidikan') },
  { title: 'Titik evakuasi', items: namedPlaces('jalur-evakuasi') },
])
const profileGroups = computed(() => {
  const boundary = profileBoundary.value
  if (!boundary) return []
  return placeGroups.value.map(({ title, items }) => ({ title, items: items.filter(({ position }) => containsPosition(boundary, [position.lng, position.lat])) })).filter(({ items }) => items.length)
})
function profileNumber(field: string) {
  const value = profileBoundary.value?.properties?.[field]
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined
}
function loadProfile() {
  return Promise.allSettled(availableProfileCodes.value.map(gis.load))
}
watch(availableProfileCodes, loadProfile)
function closeProfile() {
  profileOpen.value = false
  const trigger = profileTrigger.value?.$el
  if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true })
}
function toggleProfile() {
  if (mobile.value) legendOpen.value = false
  if (profileOpen.value) {
    closeProfile()
    return
  }
  if (mobile.value) profileDusun.value = undefined
  profileOpen.value = true
  map?.closePopup()
}
function selectProfileDusun(name: string, source: 'map' | 'search' | 'profile' = 'search') {
  profileDusun.value = name
  if (mobile.value) {
    profileOpen.value = true
    if (source !== 'profile') profile.value?.collapse()
  }
  if (!profileOpen.value) return
  map?.closePopup()
  if ((mobile.value || source !== 'map') && profileBoundary.value) {
    const bounds = L.geoJSON(profileBoundary.value).getBounds()
    focusBounds(bounds, 17)
  }
}
function showProfilePopup(position: L.LatLng, popup: HTMLElement) {
  map?.openPopup(popup, position, {
    closeButton: false,
    className: 'location-popup gis-popup',
    autoPanPaddingTopLeft: L.point(12, (toolbar.value?.offsetHeight ?? 64) + 24),
    autoPanPaddingBottomRight: L.point(12, 100),
  })
}
const tileError = ref(false)
const pinRetry = ref<'idle' | 'loading' | 'failed'>('idle')
const retryingTiles = ref(false)
const pinError = computed(() => error.value?.message ?? (pinRetry.value === 'failed' ? 'Cannot load locations.' : ''))
const mapError = computed(() => [pinError.value, ewsError.value, tileError.value ? 'Map tiles could not load.' : ''].filter(Boolean).join(' '))
const retryingMap = computed(() => pinRetry.value === 'loading' || (ewsState.value === 'loading' && Boolean(ewsError.value)) || retryingTiles.value)
const locationSupported = useSupported(() => Boolean(navigator.geolocation))
const { state: locationPermission, isSupported: permissionSupported } = usePermission('geolocation', { controls: true })
const locationState = ref<'idle' | 'locating' | 'located' | 'denied' | 'error'>('idle')
const userLocationLabel = 'Lokasi Anda'
const showLocationAction = computed(
  () => locationSupported.value && (locationPermission.value === 'prompt' || !permissionSupported.value) && (locationState.value === 'idle' || locationState.value === 'locating')
)
const locationWarning = computed(() => {
  if (locationPermission.value === 'denied' || locationState.value === 'denied') return 'Akses lokasi diblokir. Izinkan akses lokasi di pengaturan situs pada browser Anda.'
  if (locationState.value === 'error') return 'Lokasi tidak dapat ditemukan. Periksa layanan lokasi perangkat, lalu muat ulang halaman.'
  return ''
})
onClickOutside(
  legendRoot,
  () => {
    if (mobile.value) legendOpen.value = false
  },
  { ignore: ['.map-welcome', '[data-slot=dialog-overlay]'] }
)
watch(mobile, (isMobile) => {
  layersOpen.value = false
  if (isMobile) legendOpen.value = false
})
async function closeLayers() {
  layersOpen.value = false
  await nextTick()
  layersAnchor.value?.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')?.focus({ preventScroll: true })
}
async function retryMap() {
  if (retryingMap.value) return
  if (ewsState.value === 'error') retryEws()
  if (tileError.value) retryTiles()
  if (!pinError.value) return
  pinRetry.value = 'loading'
  try {
    await refresh()
    pinRetry.value = 'idle'
  } catch {
    pinRetry.value = 'failed'
  }
}
let map: L.Map | undefined
let tiles: L.TileLayer | undefined
let tileRetryFailed = false
let markers: L.LayerGroup | undefined
let ewsLayers: L.LayerGroup | undefined
let observer: ResizeObserver | undefined
let gisGroup: L.LayerGroup | undefined
let profileHighlight: L.GeoJSON | undefined
let gisPolygonRenderer: L.Canvas | undefined
const vectorLayers = new Map<string, L.GeoJSON>()
let gisToggleSequence = 0
let locationWatch: number | undefined
let locationMarker: L.Marker | undefined
function clearLocation() {
  if (locationWatch !== undefined) navigator.geolocation.clearWatch(locationWatch)
  locationWatch = undefined
  locationMarker?.remove()
  locationMarker = undefined
}
function locate() {
  if (!map || !locationSupported.value || locationWatch !== undefined) return
  locationState.value = 'locating'
  locationWatch = navigator.geolocation.watchPosition(
    ({ coords }) => {
      if (!map || locationWatch === undefined) return
      const position = L.latLng(coords.latitude, coords.longitude)
      if (locationMarker) {
        locationMarker.setLatLng(position)
      } else {
        locationMarker = L.marker(position, {
          title: userLocationLabel,
          alt: userLocationLabel,
          keyboard: false,
          interactive: false,
          icon: L.divIcon({ className: 'map-user-location', iconSize: [16, 16] }),
        }).addTo(map)
      }
      locationState.value = 'located'
    },
    (reason) => {
      if (locationWatch === undefined) return
      clearLocation()
      locationState.value = reason.code === reason.PERMISSION_DENIED ? 'denied' : 'error'
    },
    { maximumAge: 30_000, timeout: 10_000 }
  )
}
function syncLocationPermission(permission: PermissionState | undefined, previousPermission?: PermissionState) {
  if (permission === 'granted') locate()
  else if (permission === 'denied' || previousPermission === 'granted' || locationState.value === 'denied') {
    clearLocation()
    locationState.value = permission === 'denied' ? 'denied' : 'idle'
  }
}
watch(locationPermission, syncLocationPermission)
async function toggleGisLayer(id: string, code: GisDatasetCode) {
  const sequence = ++gisToggleSequence
  await gis.toggle(id, code)
  const overlay = gis.datasets[code]
  if (sequence !== gisToggleSequence || !map || !gis.selected.value.includes(id) || overlay?.kind !== 'tiles') return
  const { bounds, header } = overlay.data
  const zoom = map.getBoundsZoom(bounds, false, L.point(48, 48))
  map.setView(bounds.getCenter(), Math.max(header.minZoom, Math.min(zoom, header.maxZoom)), { animate: false })
}
function focusBounds(bounds: L.LatLngBounds, maxZoom: number) {
  if (!map || !bounds.isValid()) return
  const top = (toolbar.value?.offsetHeight ?? 64) + 16
  let bottom = 112
  if (profileOpen.value && mobile.value && secondaryControls.value) {
    const controls = map.getContainer().getBoundingClientRect().bottom - secondaryControls.value.getBoundingClientRect().top - keyboardOffset.value
    bottom = Math.min(controls + 176, map.getSize().y - top - 32)
  }
  map.fitBounds(bounds, {
    maxZoom,
    paddingTopLeft: L.point(profileOpen.value && !mobile.value ? 372 : 20, top),
    paddingBottomRight: L.point(20, bottom),
    animate: false,
  })
}
async function focusGisLayer(layer: (typeof gisLayers)[number]) {
  if (!gis.selected.value.includes(layer.id)) await toggleGisLayer(layer.id, layer.code)
  if (!gis.selected.value.includes(layer.id)) return
  const overlay = gis.datasets[layer.code]
  if (overlay?.kind === 'tiles') {
    focusBounds(overlay.data.bounds, overlay.data.header.maxZoom)
    return
  }
  const bounds = vectorLayers.get(layer.id)?.getBounds()
  if (bounds) focusBounds(bounds, 17)
}
function focusFeature(layer: L.Marker) {
  if (!map?.hasLayer(layer)) return
  map.setView(layer.getLatLng(), Math.max(16, map.getZoom()), { animate: false })
  layer.openPopup()
}
function renderGis() {
  if (!gisGroup) return
  gisGroup.clearLayers()
  vectorLayers.clear()
  for (const definition of gisLayers) {
    if (!gis.selected.value.includes(definition.id)) continue
    const overlay = gis.datasets[definition.code]
    if (!overlay) continue
    if (overlay.kind === 'tiles') {
      new GisRasterTiles(overlay.data, { pane: 'gis-tiles' })
        .on('tileerror', () => {
          gis.error.value = `Ubin ${definition.label} tidak dapat dimuat.`
        })
        .addTo(gisGroup)
      continue
    }
    const code = definition.code
    const progeo = isProgeoDataset(code)
    const batasDusun = definition.id === 'batas-dusun'
    const boundaryPopup = batasDusun && !gis.selected.value.includes('dusun-demografi')
    const isDusunOverlay = (dusunProfileCodes as readonly string[]).includes(code)
    const companionOverlays = isDusunOverlay
      ? dusunProfileCodes
          .filter((companionCode) => companionCode !== code && gis.selected.value.includes(companionCode))
          .map((companionCode) => ({ code: companionCode, overlay: gis.datasets[companionCode] }))
      : []
    const legend = gisLegend(definition.id)
    const options: L.GeoJSONOptions & L.PathOptions = {
      pane: gisPane(definition.id),
      filter: cropFilter(definition.id) ?? evacuationFilter(definition.id),
      className: batasDusun ? 'batas-dusun' : '',
      renderer: definition.id === 'kerentanan-fisik' || definition.id === 'rumah' ? gisPolygonRenderer : undefined,
      style: (feature) => gisStyle(definition.id, feature),
      pointToLayer: (feature, latlng) => {
        const point = isEvacuationLayer(definition.id) ? evacuationStyle(feature) : legend[0]
        if (point?.symbol !== 'point') return L.circleMarker(latlng, { pane: 'gis-points', radius: 7 })
        const icon = document.createElement('i')
        icon.className = `ri-${point.icon}-line`
        icon.setAttribute('aria-hidden', 'true')
        icon.style.backgroundColor = point.color
        const name = feature.properties?.name ?? feature.properties?.Nama ?? feature.properties?.['Nama UMKM']
        return L.marker(latlng, {
          pane: 'gis-points',
          title: typeof name === 'string' && name ? `${point.label} · ${name}` : point.label,
          icon: L.divIcon({ className: 'gis-point-marker', html: icon, iconSize: [28, 28], iconAnchor: [14, 14], popupAnchor: [0, -12] }),
        })
      },
      onEachFeature: (feature, featureLayer) => {
        const name = feature.properties?.['NAMA DUSUN']
        if (batasDusun && typeof name === 'string' && name) {
          const label = document.createElement('span')
          label.textContent = name
          featureLayer.bindTooltip(label, { permanent: true, direction: 'center', pane: 'gis-dusun-labels', className: 'batas-dusun-label' })
        }
        const profileName = dusunName(feature)
        if (profileName) {
          featureLayer.on('click keypress', (event: L.LeafletMouseEvent | L.LeafletKeyboardEvent) => {
            if (event.originalEvent instanceof KeyboardEvent && event.originalEvent.key !== 'Enter') return
            selectProfileDusun(profileName, 'map')
          })
        }
        if (profileName && mobile.value) return
        featureLayer.bindPopup(
          () => {
            const popup = featureLayer.getPopup()
            if (popup && toolbar.value) {
              popup.options.autoPanPaddingTopLeft = L.point(12, toolbar.value.offsetHeight + 24)
              popup.options.autoPanPaddingBottomRight = L.point(12, 100)
            }
            if (progeo) {
              const related = companionOverlays.flatMap(({ code: companionCode, overlay: companion }) => {
                if (companion?.kind !== 'geojson') return []
                const match = companion.data.features.find(({ properties }) => properties?.Id === feature.properties?.Id && properties?.['NAMA DUSUN'] === feature.properties?.['NAMA DUSUN'])
                return match ? [{ code: companionCode, feature: match }] : []
              })
              if (boundaryPopup) {
                if (!related.length) return progeoPopup('batas-dusun', feature)
                return progeoPopup(
                  related[0].code,
                  related[0].feature,
                  related.slice(1).map((item) => item.feature)
                )
              }
              return progeoPopup(
                code,
                feature,
                related.map((item) => item.feature)
              )
            }
            const fields: [string, unknown][] = []
            const labels = [
              ['hazardClass', 'Kelas bahaya'],
              ['capacityClass', 'Kelas kapasitas'],
              ['capacityScore', 'Skor kapasitas'],
              ['vulnerabilityClass', 'Kelas kerentanan'],
              ['landUse', 'Penggunaan lahan'],
              ['estimatedPopulation', 'Estimasi penduduk'],
              ['location', 'Lokasi'],
              ['parcelId', 'ID persil'],
              ['name', 'Nama'],
            ]
            for (const [key, label] of labels) {
              const value = feature.properties?.[key]
              if (key === 'landUse' && value === definition.label) continue
              if (key === 'capacityClass' && value === null) fields.push([label, 'Tidak tersedia'])
              else if (value !== null && value !== undefined) fields.push([label, value])
            }
            return gisFeaturePopup(evacuationStyle(feature)?.label ?? definition.label, fields)
          },
          { closeButton: false, className: 'location-popup gis-popup', autoPanPaddingBottomRight: L.point(12, 52) }
        )
        if (profileName) {
          featureLayer.on('popupopen', () => {
            if (profileOpen.value) featureLayer.closePopup()
          })
        }
      },
    }
    const vectorLayer = L.geoJSON(overlay.data, options).addTo(gisGroup)
    vectorLayers.set(definition.id, vectorLayer)
  }
}
function mapGisLegend(layer: (typeof gisLayers)[number]): ReturnType<typeof gisLegend> {
  const overlay = gis.datasets[layer.code]
  if (overlay?.kind === 'tiles') return overlay.data.metadata.legend
  return isGisTileDataset(layer.code) ? [] : gisLegend(layer.id)
}
const visibleLegends = computed(() => gisLayers.filter((layer) => gis.selected.value.includes(layer.id)).map((layer) => ({ ...layer, entries: mapGisLegend(layer) })))
watch([profileOpen, profileBoundary], ([open, boundary]) => {
  profileHighlight?.remove()
  profileHighlight =
    open && boundary && map ? L.geoJSON(boundary, { pane: 'gis-profile', interactive: false, style: { color: 'var(--md-sys-color-primary)', weight: 3, fillOpacity: 0.12 } }).addTo(map) : undefined
})
function renderPins() {
  if (!markers || !map) return
  markers?.clearLayers()
  const places: MapSearchItem[] = []
  for (const pin of pins.value) {
    const marker = L.marker([pin.latitude, pin.longitude], {
      title: pin.name,
      keyboard: true,
      icon: L.divIcon({
        className: '',
        html: '<span style="display:block;width:20px;height:20px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#b42318;border:3px solid white;box-shadow:0 2px 6px #0006"></span>',
        iconSize: [24, 24],
        iconAnchor: [12, 24],
        popupAnchor: [0, -24],
      }),
    })
    const content = document.createElement('section')
    content.setAttribute('aria-label', 'Location details')
    const heading = document.createElement('h2')
    heading.className = 'text-base font-semibold'
    heading.textContent = pin.name
    content.append(heading)
    if (pin.description) {
      const description = document.createElement('p')
      description.className = 'mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed'
      description.textContent = pin.description
      content.append(description)
    }
    const toolbarHeight = host.value?.parentElement?.querySelector('.map-toolbar')?.getBoundingClientRect().height ?? 100
    marker.bindPopup(content, { closeButton: false, className: 'location-popup', maxWidth: 320, autoPanPaddingTopLeft: L.point(20, toolbarHeight + 20) })
    marker.addTo(markers)
    places.push({ id: `pin:${pin.id}`, title: pin.name, detail: pin.description || 'Lokasi', icon: 'map-pin', select: () => focusFeature(marker) })
  }
  pinSearch.value = places
}
const statusLabels: Record<EwsStation['statusCode'], string> = {
  normal: 'Normal and active',
  warning: 'Danger',
  maintenance: 'Under repair',
  telemetry_inactive: 'Telemetry inactive',
  unknown: 'Unknown',
}
const typeLabels: Record<EwsStation['type'], string> = { flood: 'Flood', landslide: 'Landslide', tsunami: 'Tsunami' }
const iconBaseUrl = `${import.meta.env.BASE_URL}ews-icons/`
const iconStates: Record<EwsStation['statusCode'], string> = { normal: 'normal', warning: 'warning', maintenance: 'maintenance', telemetry_inactive: 'inactive', unknown: 'inactive' }
const legendGroups = [
  { type: 'landslide', statuses: ['telemetry_inactive', 'normal', 'warning', 'maintenance'] },
  { type: 'flood', statuses: ['telemetry_inactive', 'normal', 'warning', 'maintenance'] },
  { type: 'tsunami', statuses: ['telemetry_inactive', 'normal', 'maintenance'] },
] as const
const readings: { key: keyof EwsStation['readings']; label: string; unit: string }[] = [
  { key: 'waterLevelMeters', label: 'Water level', unit: 'm' },
  { key: 'rainfallMm', label: 'Rainfall', unit: 'mm' },
  { key: 'groundMovementCm', label: 'Ground movement', unit: 'cm' },
  { key: 'humidityPercent', label: 'Humidity', unit: '%' },
  { key: 'batteryVolts', label: 'Battery', unit: 'V' },
  { key: 'sensorBatteryVolts', label: 'Sensor battery', unit: 'V' },
  { key: 'hornOhms', label: 'Horn', unit: 'Ω' },
]
function renderEws() {
  if (!ewsLayers) return
  ewsLayers.clearLayers()
  const places: MapSearchItem[] = []
  for (const station of stations.value) {
    const iconState = iconStates[station.statusCode]
    const extension = iconState === 'warning' ? 'gif' : 'svg'
    const marker = L.marker([station.latitude, station.longitude], {
      title: `${station.name} — ${statusLabels[station.statusCode]}`,
      keyboard: true,
      icon:
        station.statusCode === 'unknown'
          ? L.divIcon({ className: 'ews-unknown-icon', html: '?', iconSize: [28, 28], iconAnchor: [14, 28], popupAnchor: [0, -28] })
          : L.icon({
              iconUrl: `${iconBaseUrl}${station.type}-${iconState}.${extension}`,
              iconSize: [32, 37],
              iconAnchor: [16, 37],
              popupAnchor: [0, -28],
            }),
    })
    const content = document.createElement('section')
    content.setAttribute('aria-label', 'Early warning station details')
    const heading = document.createElement('h2')
    heading.className = 'text-base font-semibold'
    heading.textContent = station.name
    content.append(heading)
    const status = document.createElement('p')
    status.className = 'mt-1 text-sm'
    status.textContent = `${typeLabels[station.type]} · ${statusLabels[station.statusCode]}`
    content.append(status)
    const list = document.createElement('dl')
    list.className = 'mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm'
    for (const reading of readings) {
      const value = station.readings[reading.key]
      if (value === null) continue
      const term = document.createElement('dt')
      term.textContent = reading.label
      const detail = document.createElement('dd')
      detail.textContent = `${value} ${reading.unit}`
      list.append(term, detail)
    }
    if (list.childElementCount) content.append(list)
    const updated = document.createElement('p')
    updated.className = 'mt-2 text-xs'
    updated.textContent = `Source update: ${station.sourceUpdatedAt && /^\d{4}-\d{2}-\d{2}/.test(station.sourceUpdatedAt) ? station.sourceUpdatedAt : 'Unavailable'}`
    content.append(updated)
    const toolbarHeight = host.value?.parentElement?.querySelector('.map-toolbar')?.getBoundingClientRect().height ?? 100
    marker.bindPopup(content, { closeButton: false, className: 'location-popup', maxWidth: 320, autoPanPaddingTopLeft: L.point(20, toolbarHeight + 20) })
    L.circle(marker.getLatLng(), {
      radius: 1_000,
      pane: 'ews-ranges',
      stroke: false,
      fillColor: `url(#${detectionFillId})`,
      fillOpacity: 1,
      interactive: false,
      className: 'ews-detection-range',
    }).addTo(ewsLayers)
    marker.addTo(ewsLayers)
    places.push({
      id: `ews:${station.type}:${station.name}:${station.latitude}:${station.longitude}`,
      title: station.name,
      detail: 'Stasiun EWS',
      icon: 'broadcast',
      select: () => focusFeature(marker),
    })
  }
  stationSearch.value = places
}
watch(pins, renderPins)
watch(stations, renderEws)
function retryTiles() {
  if (!tiles) return
  tileRetryFailed = false
  retryingTiles.value = true
  tiles.redraw()
  if (!tiles.isLoading()) retryingTiles.value = false
}
onMounted(() => {
  if (!host.value) return
  const animate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const bounds = L.latLngBounds([kalonganBoundingBox.south, kalonganBoundingBox.west], [kalonganBoundingBox.north, kalonganBoundingBox.east])
  const locationMap = L.map(host.value, { zoomAnimation: animate, fadeAnimation: animate, markerZoomAnimation: animate, zoomControl: false, zoomSnap: 0.25 })
  const initialZoom = Math.min(locationMap.getBoundsZoom(bounds, false, L.point(32, 32)), 15)
  map = locationMap.setView(kalonganCenter, initialZoom)
  map.on('popupopen', ({ popup }) => {
    popupHost.value = popup.getElement()
    if (mobile.value) profileOpen.value = false
  })
  map.on('popupclose', () => {
    popupHost.value = undefined
  })
  map.createPane('gis-tiles').style.zIndex = '345'
  map.createPane('gis-polygons').style.zIndex = '350'
  map.createPane('gis-crops').style.zIndex = '355'
  gisPolygonRenderer = L.canvas({ pane: 'gis-polygons' })
  map.createPane('ews-ranges').style.zIndex = '360'
  map.createPane('gis-roads').style.zIndex = '405'
  map.createPane('gis-routes').style.zIndex = '410'
  map.createPane('gis-points').style.zIndex = '420'
  map.createPane('gis-profile').style.zIndex = '415'
  const dusunLabels = map.createPane('gis-dusun-labels')
  dusunLabels.style.zIndex = '425'
  const syncZoom = () => {
    canZoomIn.value = locationMap.getZoom() < locationMap.getMaxZoom()
    canZoomOut.value = locationMap.getZoom() > locationMap.getMinZoom()
    dusunLabels.hidden = locationMap.getZoom() < dusunLabelMinZoom
  }
  locationMap.on('zoomend zoomlevelschange', syncZoom)
  tiles = L.tileLayer(import.meta.env.VITE_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map)
  syncZoom()
  const attributionControl = locationMap.attributionControl?.getContainer()
  if (attributionControl) attribution.value?.append(attributionControl)
  const viewport = window.visualViewport
  if (viewport) {
    useEventListener(viewport, ['resize', 'scroll'], () => {
      keyboardOffset.value = viewport.scale === 1 ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) : 0
    })
  }
  tiles.on('tileerror', () => {
    tileError.value = true
    tileRetryFailed = true
  })
  tiles.on('load', () => {
    if (!retryingTiles.value) return
    tileError.value = tileRetryFailed
    retryingTiles.value = false
  })
  gisGroup = L.layerGroup().addTo(map)
  watchEffect(renderGis)
  markers = L.layerGroup().addTo(map)
  ewsLayers = L.layerGroup().addTo(map)
  syncLocationPermission(locationPermission.value)
  observer = new ResizeObserver(() => map?.invalidateSize())
  observer.observe(host.value)
  renderPins()
  renderEws()
})
onBeforeUnmount(() => {
  clearLocation()
  observer?.disconnect()
  map?.remove()
})
</script>
<template>
  <div class="location-map absolute inset-0 isolate overflow-hidden" :class="{ 'capacity-active': gis.selected.value.includes('kapasitas') && !profileOpen }">
    <svg width="0" height="0" aria-hidden="true" class="pointer-events-none absolute text-info">
      <defs>
        <radialGradient :id="detectionFillId">
          <stop offset="72%" stop-color="currentColor" />
          <stop offset="100%" stop-color="currentColor" stop-opacity="0" />
        </radialGradient>
      </defs>
    </svg>
    <div ref="host" class="absolute inset-0 z-0" aria-label="Location map" />
    <Teleport v-if="popupHost" :to="popupHost">
      <IconButton type="button" variant="standard" ariaLabel="Close popup" class="absolute right-1 top-1 size-9" @click.stop="map?.closePopup()">
        <Icon name="close" />
      </IconButton>
    </Teleport>
    <Toolbar v-if="!mobile" orientation="vertical" class="absolute bottom-3 left-3 z-10" v-bind="{ 'aria-label': 'Zoom' }">
      <ToolbarButton as-child :disabled="!canZoomIn">
        <IconButton type="button" variant="standard" ariaLabel="Zoom in" @click="map?.zoomIn($event.shiftKey ? 3 : 1)">
          <Icon name="add" />
        </IconButton>
      </ToolbarButton>
      <ToolbarButton as-child :disabled="!canZoomOut">
        <IconButton type="button" variant="standard" ariaLabel="Zoom out" @click="map?.zoomOut($event.shiftKey ? 3 : 1)">
          <Icon name="subtract" />
        </IconButton>
      </ToolbarButton>
    </Toolbar>
    <div ref="toolbar" class="map-toolbar absolute inset-x-0 top-0 z-[498] lg:z-[500] px-5 py-5 text-on-surface sm:px-7 sm:py-6">
      <div class="map-atmosphere pointer-events-none absolute inset-x-0 -bottom-16 top-0" aria-hidden="true">
        <div />
        <div />
        <div />
      </div>
      <div class="map-toolbar-row relative flex flex-wrap items-center justify-between gap-3">
        <div class="flex min-w-0 items-center gap-1">
          <slot />
          <IconButton
            v-if="!mobile"
            ref="profileTrigger"
            variant="standard"
            type="button"
            ariaLabel="Tentang Kalongan"
            v-bind="{ title: 'Tentang Kalongan', 'aria-expanded': profileOpen, 'aria-controls': profileOpen ? 'kalongan-profile' : undefined }"
            @click="toggleProfile"
          >
            <Icon name="information" />
          </IconButton>
          <TooltipProvider v-if="locationWarning">
            <Tooltip :delay-duration="300">
              <TooltipTrigger as-child>
                <IconButton variant="standard" tone="error" ariaLabel="Masalah lokasi" class="map-location-warning w-8 min-w-8">
                  <Icon name="error-warning" />
                </IconButton>
              </TooltipTrigger>
              <TooltipContent side="bottom" align="start">{{ locationWarning }}</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
        <div class="ml-auto flex flex-wrap items-center justify-end gap-2">
          <slot name="actions" />
        </div>
      </div>
      <div ref="attribution" class="map-attribution relative mt-2 flex justify-end empty:hidden" />
    </div>
    <Transition name="map-profile">
      <KalonganProfile
        v-if="profileOpen"
        ref="profile"
        :style="{ '--map-keyboard-offset': `${keyboardOffset}px` }"
        :dusun="profileNames"
        :selected="profileDusun"
        :population="profileNumber('PENDUDUK')"
        :households="profileNumber('KK')"
        :fruits="fruitNames(profileBoundary?.properties?.BUAH)"
        :crops="profileCrops"
        :fields="profileFields"
        :health-count="healthFacilities.length"
        :groups="profileGroups"
        :loading="profileLoading"
        :failed="profileFailed"
        @close="closeProfile"
        @overview="profileDusun = undefined"
        @select="selectProfileDusun($event, 'profile')"
        @retry="loadProfile"
      />
    </Transition>
    <DialogRoot v-model:open="layersOpen" :modal="false">
      <div class="map-controls absolute flex items-end gap-2" :style="{ '--map-keyboard-offset': `${keyboardOffset}px` }">
        <div ref="secondaryControls" class="map-secondary-controls pointer-events-none absolute inset-x-0 z-[500] grid gap-2 empty:hidden">
          <div class="map-helpers flex min-h-10 items-center justify-end gap-2 lg:empty:hidden" :inert="layersOpen">
            <div v-if="showLocationAction" class="pointer-events-auto min-w-0 flex-1">
              <Button type="button" variant="elevated" class="map-control map-location-trigger w-full min-w-0 px-3" :disabled="locationState === 'locating'" @click="locate">
                <template #leading><Icon name="crosshair" /></template>
                <span class="truncate" aria-live="polite">{{ locationState === 'locating' ? 'Mencari lokasi…' : 'Izinkan lokasi' }}</span>
              </Button>
            </div>
            <div v-if="mapError || retryingMap" class="map-control-square pointer-events-auto shrink-0" :aria-busy="retryingMap">
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger as-child>
                    <IconButton type="button" variant="standard" tone="error" ariaLabel="Refresh map data" class="map-control map-control-square" :disabled="retryingMap" @click="retryMap">
                      <Icon name="refresh" class="text-error" :class="{ 'motion-safe:animate-spin': retryingMap }" />
                    </IconButton>
                  </TooltipTrigger>
                  <TooltipContent>{{ retryingMap ? 'Refreshing map data…' : mapError }}</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          </div>
          <MapSearch class="pointer-events-auto" :items="searchItems" :loading="profileLoading" @focusin="mobile && (legendOpen = false)" />
        </div>
        <div class="relative z-[500] grid min-w-0 flex-1 grid-cols-2 gap-2 lg:w-64 lg:flex-none lg:grid-cols-1" :inert="layersOpen">
          <CollapsibleRoot ref="legendRoot" v-model:open="legendOpen" class="min-w-0">
            <CollapsibleTrigger as-child>
              <Button type="button" variant="elevated" class="map-control relative z-10 w-full min-w-0 gap-1 px-2 lg:justify-between lg:px-4">
                <template v-if="!mobile" #leading><Icon name="map-2" /></template>
                {{ mobile ? 'Legenda' : 'Legend' }}
                <template #trailing><Icon :name="legendOpen ? 'arrow-down-s' : 'arrow-up-s'" /></template>
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent class="legend-content map-drawer">
              <div class="map-drawer-surface">
                <div class="legend-items space-y-2 overflow-y-auto overscroll-contain px-3 py-2 text-xs">
                  <section v-for="layer in visibleLegends" :key="layer.id">
                    <h2 v-if="layer.entries.length > 1" class="font-medium">{{ layer.label }}</h2>
                    <ul class="mt-1 space-y-1">
                      <li v-for="entry in layer.entries" :key="entry.label" class="flex items-center gap-2">
                        <span
                          v-if="entry.symbol === 'point'"
                          aria-hidden="true"
                          class="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-white"
                          :style="{ backgroundColor: entry.color }"
                        >
                          <Icon :name="entry.icon" size="sm" />
                        </span>
                        <span
                          v-else
                          class="shrink-0 border"
                          :class="[entry.symbol === 'line' ? 'h-1 w-5 rounded-full' : 'h-3 w-5 rounded-sm', entry.symbol === 'outline' && 'border-dashed']"
                          :style="{
                            backgroundColor: entry.symbol === 'outline' || layer.id === 'persil-tanah' || layer.id === 'batas-administrasi' ? 'transparent' : entry.color,
                            borderColor: entry.color,
                          }"
                        /><span>{{ entry.label }}</span>
                      </li>
                    </ul>
                  </section>
                  <section v-for="group in legendGroups" :key="group.type">
                    <h2 class="font-medium">{{ typeLabels[group.type] }}</h2>
                    <ul class="mt-1 space-y-1">
                      <li v-for="status in group.statuses" :key="status" class="flex items-center gap-2">
                        <img :src="`${iconBaseUrl}${group.type}-${iconStates[status]}.${status === 'warning' ? 'gif' : 'svg'}`" alt="" class="size-5 object-contain" />
                        <span>{{ statusLabels[status] }}</span>
                      </li>
                    </ul>
                  </section>
                  <div class="flex items-center gap-2"><span aria-hidden="true" class="ews-unknown-icon size-5">?</span><span>Unknown status</span></div>
                </div>
              </div>
            </CollapsibleContent>
          </CollapsibleRoot>
          <Button
            v-if="mobile"
            ref="profileTrigger"
            type="button"
            variant="elevated"
            class="map-control relative z-10 w-full min-w-0 gap-1 whitespace-nowrap px-2"
            v-bind="{ 'aria-expanded': profileOpen, 'aria-controls': profileOpen ? 'kalongan-profile' : undefined }"
            @click="toggleProfile"
          >
            Profil desa
            <template #trailing><Icon :name="profileOpen ? 'arrow-down-s' : 'arrow-up-s'" /></template>
          </Button>
        </div>
        <div ref="layersAnchor" class="map-layers map-control-square relative z-[500] shrink-0">
          <div class="map-layers-surface pointer-events-none absolute bottom-0 right-0 overflow-hidden" :class="{ 'is-open': layersOpen }">
            <Transition name="map-layers-content">
              <DialogContent
                v-if="layersOpen"
                v-bind="{ 'aria-describedby': undefined }"
                class="map-layers-panel absolute bottom-0 right-0 flex flex-col text-on-surface outline-none"
                @escape-key-down.prevent="closeLayers"
              >
                <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
                  <GisLayerPicker
                    :available="gis.available.value"
                    :selected="gis.selected.value"
                    :loading="gis.loading.value"
                    :loading-codes="gis.loadingCodes.value"
                    :error="gis.error.value"
                    @toggle="toggleGisLayer"
                    @retry="gis.refresh"
                  />
                </div>
                <footer class="flex shrink-0 items-center justify-between pl-4">
                  <DialogTitle class="text-sm font-medium leading-5">Map layers</DialogTitle>
                  <IconButton type="button" variant="standard" ariaLabel="Close map layers" class="map-control-square border-0 focus-visible:outline-offset-[-3px]" @click="closeLayers" />
                </footer>
              </DialogContent>
            </Transition>
          </div>
          <DialogTrigger as-child>
            <IconButton v-show="!layersOpen" type="button" variant="standard" ariaLabel="Map layers" class="map-control map-control-square border-0 focus-visible:outline-offset-[-3px]" />
          </DialogTrigger>
          <span class="map-layers-icon text-on-surface" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false">
              <MotionPath :initial="false" :animate="{ d: layersOpen ? 'M 6 6 L 9 9 L 12 12 L 15 15 L 18 18' : 'M 4 8 L 12 4 L 20 8 L 12 12 L 4 8' }" :transition="layersIconTransition" />
              <MotionPath :initial="false" :animate="{ d: layersOpen ? 'M 12 12 L 12 12 L 12 12' : 'M 4 12 L 12 16 L 20 12', opacity: layersOpen ? 0 : 1 }" :transition="layersIconTransition" />
              <MotionPath :initial="false" :animate="{ d: layersOpen ? 'M 6 18 L 12 12 L 18 6' : 'M 4 16 L 12 20 L 20 16' }" :transition="layersIconTransition" />
            </svg>
          </span>
          <span
            v-if="gis.selected.value.length && !layersOpen"
            aria-hidden="true"
            class="pointer-events-none absolute -right-1 -top-1 rounded-full bg-on-surface px-1.5 text-[10px] font-semibold leading-4 text-surface-container-low tabular-nums"
            >{{ gis.selected.value.length }}</span
          >
        </div>
      </div>
    </DialogRoot>
  </div>
</template>

<style scoped>
@reference "../../assets/main.css";
.location-map {
  container-type: inline-size;
  --map-controls-bottom: var(--map-mobile-controls-bottom, calc(var(--mobile-navigation-pill-height, 56px) + env(safe-area-inset-bottom, 0px) + 1.75rem));
  --map-controls-left: max(1rem, env(safe-area-inset-left, 0px));
  --map-controls-right: max(1rem, env(safe-area-inset-right, 0px));
}
@media (max-width: 1023px) and (max-height: 520px) {
  .location-map:has(.kalongan-profile) {
    --map-profile-clearance: 3rem;
  }
  .location-map:has(.kalongan-profile) .map-secondary-controls {
    visibility: hidden;
  }
}
@media (max-width: 639px) {
  .map-toolbar {
    padding-inline: 1rem;
  }
  .map-toolbar-row {
    column-gap: 0.25rem;
  }
}
@media (min-width: 1024px) {
  .location-map :deep(.kalongan-profile) {
    z-index: 501;
  }
}
.map-profile-enter-active,
.map-profile-leave-active {
  transition:
    transform 180ms ease-out,
    opacity 180ms ease-out;
}
.map-profile-enter-from,
.map-profile-leave-to {
  opacity: 0;
  transform: translateY(100%);
}
@media (max-width: 1023px) {
  .map-profile-enter-active,
  .map-profile-leave-active {
    transition: transform 300ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .map-profile-enter-from,
  .map-profile-leave-to {
    opacity: 1;
  }
}
@media (min-width: 1024px) {
  .map-profile-enter-from,
  .map-profile-leave-to {
    transform: translateX(-0.75rem);
  }
}
@media (prefers-reduced-motion: reduce) {
  .map-profile-enter-active,
  .map-profile-leave-active {
    transition: none;
  }
}
.map-controls {
  --map-control-size: 2.5rem;
  --map-drawer-overlap: calc(var(--map-control-size) / 2);
  bottom: calc(var(--map-controls-bottom) + var(--map-keyboard-offset, 0px));
  left: var(--map-controls-left);
  right: var(--map-controls-right);
}
.map-control-square {
  width: var(--map-control-size);
  min-width: var(--map-control-size);
  height: var(--map-control-size);
}
.map-secondary-controls {
  bottom: calc(var(--map-control-size) + 0.5rem);
}
.map-controls:has(.map-search-card:not([hidden])) .map-helpers {
  visibility: hidden;
}
.map-layers {
  --map-layers-width: var(--map-toolbar-width, calc(100cqw - var(--map-controls-left) - var(--map-controls-right)));
  --map-layers-height: min(20rem, calc(100svh - var(--map-controls-bottom) - env(safe-area-inset-top, 0px) - 5rem));
}
.map-layers-icon {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  pointer-events: none;
}
.map-layers-surface {
  width: 100%;
  height: 100%;
  border-radius: 1.25rem;
  transition:
    width 360ms cubic-bezier(0.22, 1, 0.36, 1),
    height 360ms cubic-bezier(0.22, 1, 0.36, 1),
    box-shadow 360ms ease,
    background-color 0s 360ms;
}
.map-layers-surface.is-open {
  @apply bg-surface-container;
  width: var(--map-layers-width);
  height: var(--map-layers-height);
  box-shadow: 0 12px 36px color-mix(in srgb, var(--md-sys-color-shadow) 28%, transparent);
  transition-delay: 0s;
}
.map-layers-panel {
  width: var(--map-layers-width);
  height: var(--map-layers-height);
  pointer-events: auto;
}
.map-layers-content-enter-active {
  transition: opacity 140ms ease 110ms;
}
.map-layers-content-leave-active {
  pointer-events: none;
  transition: opacity 120ms ease;
}
.map-layers-content-enter-from,
.map-layers-content-leave-to {
  opacity: 0;
}
.legend-items {
  max-height: min(26rem, calc(100svh - var(--map-controls-bottom) - env(safe-area-inset-top, 0px) - 11rem));
}
@media (min-width: theme(--breakpoint-lg)) {
  .location-map {
    --map-controls-bottom: calc(env(safe-area-inset-bottom, 0px) + 1.5rem);
    --map-controls-right: max(0.75rem, env(safe-area-inset-right, 0px));
  }
  .map-controls {
    --map-toolbar-width: calc(16rem + 0.5rem + var(--map-control-size));
    left: auto;
    width: var(--map-toolbar-width);
  }
  .legend-items {
    max-height: min(26rem, calc(100svh - var(--map-controls-bottom) - env(safe-area-inset-top, 0px) - 14rem));
  }
}
@media (max-width: 1023px) {
  .map-controls:has(.legend-content:not([hidden])) :is(.map-search, .map-location-trigger) {
    visibility: hidden;
  }
  .legend-content {
    --map-drawer-overlap: 0px;
    bottom: calc(100% + 0.5rem);
    max-width: 16rem;
    border-radius: 1.25rem;
  }
}
@media (prefers-reduced-motion: reduce) {
  .legend-content {
    animation: none;
  }
  .map-layers-surface,
  .map-layers-content-enter-active,
  .map-layers-content-leave-active {
    transition: none;
  }
}

.map-atmosphere::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(to bottom, rgb(0 0 0 / 0.12), transparent 70%), linear-gradient(to bottom, color-mix(in srgb, var(--md-sys-color-surface) 72%, transparent), transparent);
}
.map-atmosphere > div {
  position: absolute;
  inset: 0;
  transform: translateZ(0);
  -webkit-mask-image: linear-gradient(to bottom, black 0%, black 40%, transparent 100%);
  mask-image: linear-gradient(to bottom, black 0%, black 40%, transparent 100%);
  -webkit-backdrop-filter: blur(2px);
  backdrop-filter: blur(2px);
}
.map-atmosphere > div:nth-child(2) {
  -webkit-mask-image: linear-gradient(to bottom, black 0%, black 25%, transparent 65%);
  mask-image: linear-gradient(to bottom, black 0%, black 25%, transparent 65%);
  -webkit-backdrop-filter: blur(6px);
  backdrop-filter: blur(6px);
}
.map-atmosphere > div:nth-child(3) {
  -webkit-mask-image: linear-gradient(to bottom, black 0%, transparent 40%);
  mask-image: linear-gradient(to bottom, black 0%, transparent 40%);
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
}
@media (prefers-reduced-transparency: reduce) {
  .map-toolbar {
    background: var(--md-sys-color-surface);
  }
  .map-atmosphere::after {
    display: none;
  }
  .map-atmosphere > div {
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }
}
</style>

<style>
@reference "../../assets/main.css";
.location-map.capacity-active .leaflet-interactive.batas-dusun {
  pointer-events: visibleStroke;
}
.location-map .leaflet-tooltip.batas-dusun-label {
  background: transparent;
  border: 0;
  box-shadow: none;
  color: #1c1917;
  font-weight: 600;
  padding: 0;
  text-shadow:
    0 0 2px #fff,
    0 0 4px #fff;
}

.location-map .leaflet-ews-ranges-pane {
  opacity: 0.18;
}
.location-map .map-user-location {
  border: 2px solid white;
  border-radius: 50%;
  background: #1a73e8;
  box-shadow: 0 1px 4px #0005;
}
.gis-point-marker i {
  display: grid;
  width: 100%;
  height: 100%;
  place-items: center;
  border: 2px solid white;
  border-radius: 50%;
  color: white;
  font-size: 1rem;
  line-height: 1;
  box-shadow: 0 2px 5px #0005;
}
.ews-unknown-icon {
  display: grid;
  place-items: center;
  border: 2px solid white;
  border-radius: 50%;
  background: #374151;
  color: white;
  font-weight: 700;
}
.location-popup .leaflet-popup-content-wrapper,
.location-popup .leaflet-popup-tip {
  background: var(--md-sys-color-surface-container-lowest);
  color: var(--md-sys-color-on-surface);
}
.location-popup .leaflet-popup-content {
  margin: 1rem;
}
.location-popup:not(.gis-popup) h2 {
  padding-right: 2rem;
}
.gis-popup .leaflet-popup-content-wrapper {
  @apply rounded-2xl bg-surface-container;
  padding: 0;
  overflow: hidden;
  text-align: start;
}
.gis-popup .leaflet-popup-tip {
  @apply bg-surface-container;
}
.gis-popup .leaflet-popup-content {
  @apply text-sm;
  width: min(20rem, calc(100cqw - 1.5rem)) !important;
  margin: 0;
  font-family: var(--md-ref-typeface-plain);
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.gis-popup-title {
  @apply px-4 py-3 pr-14 text-base font-semibold;
}
.gis-popup-body {
  @apply border-t border-outline-variant/50 px-4 pb-3;
  max-height: min(22rem, max(8rem, calc(100dvh - 12rem)));
  overflow-y: auto;
  overscroll-behavior: contain;
}
.gis-popup-row {
  @apply grid items-start gap-x-3 border-b border-outline-variant/50 py-2;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
}
.gis-popup-row dt {
  @apply text-on-surface-variant;
}
.gis-popup-row dd {
  @apply text-end font-medium tabular-nums;
}
.gis-popup-row-stacked {
  @apply grid-cols-1 gap-y-1;
}
.gis-popup-row-stacked dd {
  @apply text-start;
}
.gis-popup-gallery {
  @apply mt-3 grid grid-cols-3 gap-2 text-xs;
}
.gis-popup-gallery figcaption {
  @apply mt-1 font-medium;
}
.gis-popup-gallery a {
  @apply block rounded-lg focus-visible:outline focus-visible:outline-primary;
}
.public-map-viewport .location-map {
  --map-controls-bottom: calc(env(safe-area-inset-bottom, 0px) + 0.5rem);
}
.location-map .map-secondary-controls {
  z-index: 499;
}
@media (min-width: theme(--breakpoint-lg)) {
  .location-map .map-secondary-controls {
    left: auto;
    right: max(calc(50cqw - var(--map-controls-right) - 11rem), calc(100% + 0.75rem));
    bottom: 0;
    width: min(22rem, 100cqw - var(--map-toolbar-width) - 5rem);
  }
  .map-helpers {
    justify-self: center;
  }
}
.map-controls .map-control {
  @apply rounded-full bg-surface-container-low text-on-surface;
  height: var(--map-control-size);
  min-height: var(--map-control-size);
  box-shadow: var(--md-sys-elevation-level-1);
  -webkit-tap-highlight-color: transparent;
}
@media (hover: none) {
  .map-controls .map-control:hover:not(:active, :focus-visible)::before {
    opacity: 0;
  }
}
.map-drawer {
  @apply absolute inset-x-0 overflow-hidden bg-surface-container-low text-on-surface shadow-lg;
  bottom: var(--map-drawer-overlap);
  border-radius: var(--map-drawer-overlap) var(--map-drawer-overlap) 0 0;
}
.map-drawer-surface {
  padding: 0.375rem 0.375rem calc(var(--map-drawer-overlap) + 0.375rem);
}
.map-drawer-leave-active,
.map-drawer[data-state='closed'] {
  pointer-events: none;
}
@media (prefers-reduced-motion: no-preference) {
  .map-drawer-enter-active,
  .map-drawer[data-state='open'] {
    animation: map-drawer-up 280ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .map-drawer-leave-active,
  .map-drawer[data-state='closed'] {
    animation: map-drawer-down 240ms cubic-bezier(0.64, 0, 0.78, 0) forwards;
  }
}
@keyframes map-drawer-up {
  from {
    height: 0;
  }
  to {
    height: var(--map-drawer-height, var(--reka-collapsible-content-height));
  }
}
@keyframes map-drawer-down {
  from {
    height: var(--map-drawer-height, var(--reka-collapsible-content-height));
  }
  to {
    height: 0;
  }
}
.map-attribution .leaflet-control-attribution {
  @apply rounded-full bg-surface-container-low px-2 text-xs leading-5 text-on-surface-variant;
  float: none;
  margin: 0;
}
.map-attribution .leaflet-control-attribution a {
  @apply text-on-surface-variant underline-offset-2 hover:underline;
}
.location-map .map-toolbar {
  padding-top: calc(env(safe-area-inset-top, 0px) + 1.25rem);
  padding-left: max(1rem, env(safe-area-inset-left, 0px));
  padding-right: max(1rem, env(safe-area-inset-right, 0px));
}
.location-map .leaflet-bottom {
  bottom: env(safe-area-inset-bottom, 0px);
}
.location-map .leaflet-left {
  left: env(safe-area-inset-left, 0px);
}
.location-map .leaflet-right {
  right: env(safe-area-inset-right, 0px);
}
</style>

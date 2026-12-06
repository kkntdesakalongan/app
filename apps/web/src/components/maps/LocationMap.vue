<script setup lang="ts">
import Card from '@southneuhof/loom/components/base/Card.vue'
import { CollapsibleContent, CollapsibleRoot, CollapsibleTrigger, DialogContent, DialogDescription, DialogRoot, DialogTitle, DialogTrigger } from 'reka-ui'
import Button from '@southneuhof/loom/components/base/Button.vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import Tooltip from '@southneuhof/loom/components/base/Tooltip.vue'
import { breakpointsTailwind, onClickOutside, useBreakpoints, useEventListener, usePermission, useSupported } from '@vueuse/core'
import { computed, inject, nextTick, onMounted, onBeforeUnmount, ref, shallowRef, useId, watch } from 'vue'
import { motion, useReducedMotion, type $Transition } from 'motion-v'
import { directive as vTippy } from 'vue-tippy'
import * as L from 'leaflet'
import type { Feature } from 'geojson'
import 'leaflet/dist/leaflet.css'
import { z } from 'zod/v4'
import { mapPinsSelectSchema } from '@southneuhof/api/src/routes/(authenticated)/map-pins/schema.ts'
import { isGisTileDataset, isProgeoDataset } from '@southneuhof/api/src/routes/(authenticated)/gis-data/schema.ts'
import { routeLeaveCleanup } from '@/components/routing/routeTransition'
import { rpc } from '@/framework/rpc'
import { evacuationStyle, gisLegend, gisPane, gisStyle } from './gisStyles'
import GisLayerPicker from './GisLayerPicker.vue'
import KalonganProfile from './KalonganProfile.vue'
import { containsFacility, dusunName } from './kalonganProfile'
import MapSearch, { type MapSearchItem } from './MapSearch.vue'
import { gisLayers, useGisLayers } from './useGisLayers'
import { GisRasterTiles } from './gisRasterTiles'
import { gisFeaturePopup, progeoPopup } from './progeoPopups'
import type { EwsFilters } from './ewsFilters'
import { kalonganBoundingBox, useEwsStations, type EwsStation } from './useEwsStations'
import { useCollection, type CollectionLoadContext } from '@southneuhof/loom'
const { publicMap = false } = defineProps<{ publicMap?: boolean }>()
const kalonganCenter = L.latLng(-7.13528, 110.44667)
const dusunLabelMinZoom = 13
const pinSchema = mapPinsSelectSchema.pick({ id: true, name: true, description: true, latitude: true, longitude: true })
async function loadPins({ signal }: CollectionLoadContext) {
  const response = await rpc.public['map-pins'].$get({}, { init: { signal } })
  if (!response.ok) throw new Error('Cannot load locations.')
  return { data: z.array(pinSchema).parse(await response.json()) }
}
const { records: pins, error, refresh } = useCollection(() => ({ load: loadPins, query: {} }))
const gis = useGisLayers()
const ewsFilters = ref<EwsFilters>({})
const { stations, state: ewsState, errorMessage: ewsError, retry: retryEws } = useEwsStations(ewsFilters)
const detectionFillId = useId()
const deferCleanup = inject(routeLeaveCleanup, (cleanup) => cleanup())
const mobile = useBreakpoints(breakpointsTailwind).smaller('lg')
const layersOpen = ref(false)
const layersAnchor = ref<HTMLElement>()
const MotionPath = motion.path
const reducedMotion = useReducedMotion()
const layersIconTransition = computed<$Transition>(() => (reducedMotion.value ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 38, mass: 0.85 }))
const legendOpen = ref(!mobile.value)
const legendCard = ref<InstanceType<typeof Card>>()
const host = ref<HTMLElement>()
const toolbar = ref<HTMLElement>()
const attribution = ref<HTMLElement>()
const keyboardOffset = ref(0)
const pinSearch = shallowRef<MapSearchItem[]>([])
const stationSearch = shallowRef<MapSearchItem[]>([])
const gisSearch = shallowRef<MapSearchItem[]>([])
const searchItems = computed(() => [
  ...gisSearch.value,
  ...profileNames.value
    .filter((name) => profileOpen.value && !gisSearch.value.some((item) => item.id === `gis:${name}`))
    .map((name): MapSearchItem => ({
      id: `gis:${name}`,
      title: name,
      detail: 'Dusun',
      icon: 'community',
      select: () => {
        selectProfileDusun(name, true)
      },
    })),
  ...pinSearch.value,
  ...stationSearch.value,
  ...gisLayers
    .filter((layer) => gis.available.value.includes(layer.code))
    .map((layer): MapSearchItem => ({
      id: `layer:${layer.id}`,
      title: layer.label,
      detail: 'Lapisan peta',
      icon: 'stack',
      select: () => focusGisLayer(layer),
    })),
])
const profileOpen = ref(false)
const profileTrigger = ref<InstanceType<typeof Button>>()
const profileDusun = ref<string>()
const profileLoading = ref(false)
const profileFailed = ref(false)
const profileCodes = ['dusun-demografi', 'dusun-komoditas', 'posyandu', 'puskesmas'] as const
function profileFeatures(code: (typeof profileCodes)[number]): Feature[] {
  const overlay = gis.datasets.value[code]
  return overlay?.kind === 'geojson' ? overlay.data.features : []
}
const profileNames = computed(() =>
  profileFeatures('dusun-demografi')
    .flatMap((feature) => dusunName(feature) ?? [])
    .sort((a, b) => a.localeCompare(b, 'id'))
)
const profileBoundary = computed(() => (profileDusun.value ? profileFeatures('dusun-demografi').find((feature) => dusunName(feature) === profileDusun.value) : undefined))
const profileFruits = computed(() => {
  const value = profileFeatures('dusun-komoditas').find((feature) => profileDusun.value && dusunName(feature) === profileDusun.value)?.properties?.BUAH
  return typeof value === 'string'
    ? [
        ...new Set(
          value
            .toLocaleLowerCase('id')
            .split(',')
            .map((fruit) => fruit.trim())
            .filter((fruit) => fruit && fruit !== '-')
        ),
      ]
    : []
})
const profileFacilities = computed(() =>
  (['posyandu', 'puskesmas'] as const).flatMap((code) =>
    profileFeatures(code).flatMap((feature) => {
      const name = feature.properties?.Nama
      return typeof name === 'string' && (!profileDusun.value || (profileBoundary.value && containsFacility(profileBoundary.value, feature))) ? [{ code, name, feature }] : []
    })
  )
)
function profileNumber(field: string) {
  const value = profileBoundary.value?.properties?.[field]
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined
}
async function loadProfile() {
  if (profileLoading.value) return
  profileLoading.value = true
  profileFailed.value = false
  const results = await Promise.allSettled(profileCodes.map(gis.load))
  profileFailed.value = results.some((result) => result.status === 'rejected')
  profileLoading.value = false
}
function closeProfile() {
  profileOpen.value = false
  const trigger = profileTrigger.value?.$el
  if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true })
}
function toggleProfile() {
  if (profileOpen.value) {
    closeProfile()
    return
  }
  profileOpen.value = true
  map?.closePopup()
  void loadProfile()
}
function selectProfileDusun(name: string, focus = false) {
  profileDusun.value = name
  if (!profileOpen.value) return false
  map?.closePopup()
  if (focus && profileBoundary.value) {
    const bounds = L.geoJSON(profileBoundary.value).getBounds()
    focusBounds(bounds, 17)
  }
  return true
}
async function focusProfileFacility({ code, feature }: (typeof profileFacilities.value)[number]) {
  if (!gis.selected.value.includes(code)) await toggleGisLayer(code, code)
  if (feature.geometry?.type !== 'Point') return
  const [longitude, latitude] = feature.geometry.coordinates
  const position = L.latLng(latitude, longitude)
  vectorLayers.get(code)?.eachLayer((layer) => {
    if (!(layer instanceof L.Marker) || !layer.getLatLng().equals(position)) return
    if (mobile.value) closeProfile()
    focusFeature(layer)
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
  legendCard,
  () => {
    if (mobile.value) legendOpen.value = false
  },
  { ignore: ['.map-welcome', '.map-welcome-scrim'] }
)
watch(mobile, () => {
  layersOpen.value = false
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
async function toggleGisLayer(id: string, code: string) {
  const sequence = ++gisToggleSequence
  await gis.toggle(id, code)
  const overlay = gis.datasets.value[code]
  if (sequence !== gisToggleSequence || !map || !gis.selected.value.includes(id) || overlay?.kind !== 'tiles') return
  const { bounds, header } = overlay.data
  const zoom = map.getBoundsZoom(bounds, false, L.point(48, 48))
  map.setView(bounds.getCenter(), Math.max(header.minZoom, Math.min(zoom, header.maxZoom)), { animate: false })
}
function focusBounds(bounds: L.LatLngBounds, maxZoom: number) {
  if (!map || !bounds.isValid()) return
  map.fitBounds(bounds, {
    maxZoom,
    paddingTopLeft: L.point(profileOpen.value && !mobile.value ? 372 : 20, (toolbar.value?.offsetHeight ?? 64) + 16),
    paddingBottomRight: L.point(20, profileOpen.value && mobile.value ? 260 : 112),
    animate: false,
  })
}
async function focusGisLayer(layer: (typeof gisLayers)[number]) {
  if (!gis.selected.value.includes(layer.id)) await toggleGisLayer(layer.id, layer.code)
  if (!gis.selected.value.includes(layer.id)) return
  const overlay = gis.datasets.value[layer.code]
  if (overlay?.kind === 'tiles') {
    focusBounds(overlay.data.bounds, overlay.data.header.maxZoom)
    return
  }
  const bounds = vectorLayers.get(layer.id)?.getBounds()
  if (bounds) focusBounds(bounds, 17)
}
function focusFeature(layer: L.Layer) {
  if (!map?.hasLayer(layer)) return
  if (layer instanceof L.Marker) {
    map.setView(layer.getLatLng(), Math.max(16, map.getZoom()), { animate: false })
    layer.openPopup()
  } else if (layer instanceof L.Polygon) {
    const bounds = layer.getBounds()
    focusBounds(bounds, 17)
    layer.openPopup(bounds.getCenter())
  }
}
function renderGis() {
  if (!gisGroup) return
  gisGroup.clearLayers()
  vectorLayers.clear()
  const places = new Map<string, MapSearchItem>()
  for (const definition of gisLayers) {
    if (!gis.selected.value.includes(definition.id)) continue
    const overlay = gis.datasets.value[definition.code]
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
    const companionCode = code === 'dusun-demografi' ? 'dusun-komoditas' : code === 'dusun-komoditas' ? 'dusun-demografi' : undefined
    const companion = companionCode && gis.selected.value.includes(companionCode) ? gis.datasets.value[companionCode] : undefined
    const legend = gisLegend(definition.id)
    const options: L.GeoJSONOptions & L.PathOptions = {
      pane: gisPane(definition.id),
      renderer: definition.id === 'kerentanan-fisik' || definition.id === 'rumah' ? gisPolygonRenderer : undefined,
      style: (feature) => gisStyle(definition.id, feature),
      pointToLayer: (feature, latlng) => {
        const point = definition.id === 'jalur-evakuasi' ? evacuationStyle(feature) : legend[0]
        if (point?.symbol !== 'point') return L.circleMarker(latlng, { pane: 'gis-points', radius: 7 })
        const icon = document.createElement('i')
        icon.className = `ri-${point.icon}-line`
        icon.setAttribute('aria-hidden', 'true')
        icon.style.backgroundColor = point.color
        const name = feature.properties?.name ?? feature.properties?.Nama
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
        const profileName = publicMap ? dusunName(feature) : undefined
        if (profileName) {
          featureLayer.on('click keypress', (event: L.LeafletMouseEvent | L.LeafletKeyboardEvent) => {
            if (event.originalEvent instanceof KeyboardEvent && event.originalEvent.key !== 'Enter') return
            selectProfileDusun(profileName)
          })
        }
        featureLayer.bindPopup(
          () => {
            const popup = featureLayer.getPopup()
            if (popup && toolbar.value) {
              popup.options.autoPanPaddingTopLeft = L.point(12, toolbar.value.offsetHeight + 24)
              popup.options.autoPanPaddingBottomRight = L.point(12, publicMap ? 100 : 52)
            }
            if (progeo) {
              const related =
                companion?.kind === 'geojson'
                  ? companion.data.features.find(({ properties }) => properties?.Id === feature.properties?.Id && properties?.['NAMA DUSUN'] === feature.properties?.['NAMA DUSUN'])
                  : undefined
              if (boundaryPopup) return related ? progeoPopup('dusun-komoditas', related) : progeoPopup('batas-dusun', feature)
              return progeoPopup(code, feature, related)
            }
            const fields: [string, unknown][] = []
            const labels = [
              ['hazardClass', 'Kelas bahaya'],
              ['vulnerabilityClass', 'Kelas kerentanan'],
              ['landUse', 'Penggunaan lahan'],
              ['estimatedPopulation', 'Estimasi penduduk'],
              ['location', 'Lokasi'],
              ['parcelId', 'ID persil'],
              ['name', 'Nama'],
            ]
            for (const [key, label] of labels) {
              const value = feature.properties?.[key]
              if (value !== null && value !== undefined) fields.push([label, value])
            }
            return gisFeaturePopup(evacuationStyle(feature)?.label ?? definition.label, fields)
          },
          { className: 'location-popup gis-popup', autoPanPaddingBottomRight: L.point(12, 52) }
        )
        if (profileName) {
          featureLayer.on('popupopen', () => {
            if (profileOpen.value) featureLayer.closePopup()
          })
        }
        if (publicMap && progeo) {
          const title = name ?? feature.properties?.Nama
          if (typeof title !== 'string' || !title.trim()) return
          const point = legend[0]
          const id = `gis:${typeof name === 'string' ? name : `${code}:${title}`}`
          const item: MapSearchItem = {
            id,
            title,
            detail: typeof name === 'string' ? 'Dusun' : definition.label,
            icon: point?.symbol === 'point' ? point.icon : 'community',
            select: () => {
              if (!profileName || !selectProfileDusun(profileName, true)) focusFeature(featureLayer)
            },
          }
          places.set(id, item)
        }
      },
    }
    const vectorLayer = L.geoJSON(overlay.data, options).addTo(gisGroup)
    if (publicMap) vectorLayers.set(definition.id, vectorLayer)
  }
  if (publicMap) gisSearch.value = [...places.values()]
}
function mapGisLegend(layer: (typeof gisLayers)[number]): ReturnType<typeof gisLegend> {
  const overlay = gis.datasets.value[layer.code]
  if (overlay?.kind === 'tiles') return overlay.data.metadata.legend
  return isGisTileDataset(layer.code) ? [] : gisLegend(layer.id)
}
watch([gis.selected, gis.datasets], renderGis)
watch([profileOpen, profileBoundary], ([open, boundary]) => {
  profileHighlight?.remove()
  profileHighlight =
    open && boundary && map ? L.geoJSON(boundary, { pane: 'gis-profile', interactive: false, style: { color: 'var(--map-profile-highlight)', weight: 3, fillOpacity: 0.12 } }).addTo(map) : undefined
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
    marker.bindPopup(content, { className: 'location-popup', maxWidth: 320, autoPanPaddingTopLeft: L.point(20, toolbarHeight + 20) })
    marker.addTo(markers)
    if (publicMap) places.push({ id: `pin:${pin.id}`, title: pin.name, detail: pin.description || 'Lokasi', icon: 'map-pin', select: () => focusFeature(marker) })
  }
  if (publicMap) pinSearch.value = places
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
    marker.bindPopup(content, { className: 'location-popup', maxWidth: 320, autoPanPaddingTopLeft: L.point(20, toolbarHeight + 20) })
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
    if (publicMap)
      places.push({
        id: `ews:${station.type}:${station.name}:${station.latitude}:${station.longitude}`,
        title: station.name,
        detail: 'Stasiun EWS',
        icon: 'broadcast',
        select: () => focusFeature(marker),
      })
  }
  if (publicMap) stationSearch.value = places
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
  map.createPane('gis-tiles').style.zIndex = '345'
  map.createPane('gis-polygons').style.zIndex = '350'
  gisPolygonRenderer = L.canvas({ pane: 'gis-polygons' })
  map.createPane('ews-ranges').style.zIndex = '360'
  map.createPane('gis-roads').style.zIndex = '405'
  map.createPane('gis-routes').style.zIndex = '410'
  map.createPane('gis-points').style.zIndex = '420'
  if (publicMap) map.createPane('gis-profile').style.zIndex = '415'
  const dusunLabels = map.createPane('gis-dusun-labels')
  dusunLabels.style.zIndex = '425'
  const syncDusunLabels = () => {
    dusunLabels.hidden = locationMap.getZoom() < dusunLabelMinZoom
  }
  locationMap.on('zoomend', syncDusunLabels)
  syncDusunLabels()
  const zoom = L.control.zoom({ position: 'bottomleft' })
  watch(
    mobile,
    (isMobile) => {
      if (isMobile) zoom.remove()
      else zoom.addTo(locationMap)
    },
    { immediate: true }
  )
  tiles = L.tileLayer(import.meta.env.VITE_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map)
  if (publicMap) {
    const attributionControl = locationMap.attributionControl?.getContainer()
    if (attributionControl) attribution.value?.append(attributionControl)
    const viewport = window.visualViewport
    if (viewport) {
      useEventListener(viewport, ['resize', 'scroll'], () => {
        keyboardOffset.value = viewport.scale === 1 ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) : 0
      })
    }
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
  deferCleanup(() => map?.remove())
})
</script>
<template>
  <div class="location-map absolute inset-0 isolate">
    <svg width="0" height="0" aria-hidden="true" class="pointer-events-none absolute text-info">
      <defs>
        <radialGradient :id="detectionFillId">
          <stop offset="72%" stop-color="currentColor" />
          <stop offset="100%" stop-color="currentColor" stop-opacity="0" />
        </radialGradient>
      </defs>
    </svg>
    <div ref="host" class="absolute inset-0 z-0" aria-label="Location map" />
    <div ref="toolbar" class="map-toolbar absolute inset-x-0 top-0 z-[500] px-5 py-5 text-on-surface sm:px-7 sm:py-6">
      <div class="map-atmosphere pointer-events-none absolute inset-x-0 -bottom-16 top-0" aria-hidden="true">
        <div />
        <div />
        <div />
      </div>
      <div class="map-toolbar-row relative flex flex-wrap items-center justify-between gap-3">
        <div class="flex min-w-0 items-center gap-1">
          <slot />
          <Button
            v-if="publicMap"
            ref="profileTrigger"
            kind="icon"
            variant="standard"
            type="button"
            ariaLabel="Tentang Kalongan"
            class="map-profile-trigger"
            v-bind="{ title: 'Tentang Kalongan', 'aria-expanded': profileOpen, 'aria-controls': profileOpen ? 'kalongan-profile' : undefined }"
            @click="toggleProfile"
          >
            <template #icon><Icon name="information" /></template>
          </Button>
          <Button
            v-if="locationWarning"
            v-tippy="{ content: locationWarning, placement: 'bottom-start', trigger: 'mouseenter focus click', delay: 300, maxWidth: 260 }"
            type="button"
            kind="icon"
            variant="standard"
            color="warning"
            ariaLabel="Masalah lokasi"
            class="map-location-warning w-8 min-w-8"
          >
            <template #icon><Icon name="error-warning" /></template>
          </Button>
        </div>
        <div class="ml-auto flex flex-wrap items-center justify-end gap-2">
          <slot name="actions" />
        </div>
      </div>
      <div v-if="publicMap" ref="attribution" class="map-attribution relative mt-2 flex justify-end empty:hidden" />
    </div>
    <Transition name="map-profile">
      <KalonganProfile
        v-if="publicMap && profileOpen"
        :style="{ '--map-keyboard-offset': `${keyboardOffset}px` }"
        :dusun="profileNames"
        :selected="profileDusun"
        :population="profileNumber('PENDUDUK')"
        :households="profileNumber('KK')"
        :fruits="profileFruits"
        :facilities="profileFacilities"
        :loading="profileLoading"
        :failed="profileFailed"
        @close="closeProfile"
        @overview="profileDusun = undefined"
        @select="selectProfileDusun($event, true)"
        @facility="focusProfileFacility"
        @retry="loadProfile"
      />
    </Transition>
    <Transition name="map-profile">
      <div v-if="publicMap && profileOpen" class="map-profile-toolbar-blur lg:hidden" :style="{ '--map-keyboard-offset': `${keyboardOffset}px` }" aria-hidden="true" />
    </Transition>
    <DialogRoot v-model:open="layersOpen" :modal="false">
      <div class="map-controls absolute flex items-end gap-2" :style="publicMap ? { '--map-keyboard-offset': `${keyboardOffset}px` } : undefined">
        <div class="map-secondary-controls pointer-events-none absolute inset-x-0 z-[500] grid gap-2 empty:hidden">
          <div v-if="showLocationAction || mapError || retryingMap" class="map-helpers flex items-center justify-end gap-2" :inert="layersOpen">
            <div v-if="showLocationAction" class="pointer-events-auto min-w-0 flex-1">
              <Button
                type="button"
                variant="filled"
                class="map-location-trigger w-full min-w-0 bg-secondary px-3 text-on-secondary after:bg-on-secondary-hover focus-visible:outline-secondary focus-visible:after:bg-on-secondary-active active:after:bg-on-secondary-active aria-disabled:bg-secondary aria-disabled:text-on-secondary"
                :soft-disabled="locationState === 'locating'"
                @click="locate"
              >
                <template #icon
                  ><span aria-hidden="true"><Icon name="crosshair" /></span
                ></template>
                <span class="truncate" aria-live="polite">{{ locationState === 'locating' ? 'Mencari lokasi…' : 'Izinkan lokasi' }}</span>
              </Button>
            </div>
            <div v-if="mapError || retryingMap" class="map-control-square pointer-events-auto shrink-0" :aria-busy="retryingMap">
              <Tooltip>
                <template #trigger>
                  <Button
                    type="button"
                    kind="icon"
                    variant="filled"
                    color="warning"
                    ariaLabel="Refresh map data"
                    class="map-control-square aria-disabled:bg-warning aria-disabled:text-on-warning"
                    :soft-disabled="retryingMap"
                    @click="retryMap"
                  >
                    <template #icon><Icon name="refresh" :class="{ 'motion-safe:animate-spin': retryingMap }" /></template>
                  </Button>
                </template>
                <template #content>{{ retryingMap ? 'Refreshing map data…' : mapError }}</template>
              </Tooltip>
            </div>
          </div>
          <MapSearch v-if="publicMap" class="map-public-search pointer-events-auto" :items="searchItems" :loading="gis.loading.value" @focusin="mobile && (legendOpen = false)" />
        </div>
        <Card
          ref="legendCard"
          :variant="publicMap ? 'filled' : 'elevated'"
          color="surfaceContainer"
          v-bind="{ inert: layersOpen }"
          class="relative z-[500] min-w-0 flex-1 gap-0 p-0 lg:w-64 lg:flex-none"
          :class="{ 'overflow-visible bg-transparent': publicMap }"
        >
          <CollapsibleRoot v-model:open="legendOpen" class="flex flex-col-reverse">
            <CollapsibleTrigger
              class="map-legend-trigger group flex w-full items-center justify-between gap-2 py-2 text-left"
              :class="
                publicMap
                  ? 'map-drawer-trigger px-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary'
                  : 'px-3 text-xs font-medium transition-colors hover:bg-on-surface/[8%] focus-visible:outline-none focus-visible:bg-on-surface/[8%]'
              "
            >
              <span class="flex items-center gap-2"
                ><span aria-hidden="true" class="inline-flex text-primary"><Icon name="map-2" size="lg" /></span>Legend</span
              >
              <span aria-hidden="true" class="inline-flex transition-transform duration-[400ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-data-[state=open]:rotate-180 motion-reduce:transition-none">
                <Icon name="arrow-up-s" />
              </span>
            </CollapsibleTrigger>
            <CollapsibleContent class="legend-content" :class="{ 'map-drawer': publicMap }">
              <div :class="{ 'map-drawer-surface': publicMap }">
                <div class="legend-items space-y-2 overflow-y-auto overscroll-contain border-b border-outline-variant/50 px-3 py-2 text-xs">
                  <section v-for="layer in gisLayers.filter((item) => gis.selected.value.includes(item.id))" :key="layer.id">
                    <h2 class="font-medium">{{ layer.label }}</h2>
                    <p v-if="layer.id === 'estimasi-penduduk'" class="mt-1">Estimasi berdasarkan luas permukiman.</p>
                    <ul class="mt-1 space-y-1">
                      <li v-for="entry in mapGisLegend(layer)" :key="entry.label" class="flex items-center gap-2">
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
        </Card>
        <div ref="layersAnchor" class="map-layers map-control-square relative z-[500] shrink-0">
          <div class="map-layers-surface pointer-events-none absolute bottom-0 right-0 overflow-hidden" :class="{ 'is-open': layersOpen }">
            <Transition name="map-layers-content">
              <DialogContent v-if="layersOpen" class="map-layers-panel absolute bottom-0 right-0 flex flex-col text-on-surface outline-none" @escape-key-down.prevent="closeLayers">
                <DialogDescription class="sr-only">Pilih lapisan yang ingin ditampilkan pada peta.</DialogDescription>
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
                  <Button
                    type="button"
                    kind="icon"
                    variant="tonal"
                    ariaLabel="Close map layers"
                    class="map-layers-button map-control-square border-0 focus-visible:outline-offset-[-3px]"
                    @click="closeLayers"
                  />
                </footer>
              </DialogContent>
            </Transition>
          </div>
          <DialogTrigger as-child>
            <Button
              v-show="!layersOpen"
              type="button"
              kind="icon"
              :variant="gis.selected.value.length ? 'tonal' : 'elevated'"
              ariaLabel="Map layers"
              class="map-layers-button map-control-square border-0 focus-visible:outline-offset-[-3px]"
            />
          </DialogTrigger>
          <span class="map-layers-icon" :class="layersOpen || gis.selected.value.length ? 'text-on-secondary-container' : 'text-primary'" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false">
              <MotionPath :initial="false" :animate="{ d: layersOpen ? 'M 6 6 L 9 9 L 12 12 L 15 15 L 18 18' : 'M 4 8 L 12 4 L 20 8 L 12 12 L 4 8' }" :transition="layersIconTransition" />
              <MotionPath :initial="false" :animate="{ d: layersOpen ? 'M 12 12 L 12 12 L 12 12' : 'M 4 12 L 12 16 L 20 12', opacity: layersOpen ? 0 : 1 }" :transition="layersIconTransition" />
              <MotionPath :initial="false" :animate="{ d: layersOpen ? 'M 6 18 L 12 12 L 18 6' : 'M 4 16 L 12 20 L 20 16' }" :transition="layersIconTransition" />
            </svg>
          </span>
          <span
            v-if="gis.selected.value.length && !layersOpen"
            aria-hidden="true"
            class="pointer-events-none absolute -right-1 -top-1 rounded-full bg-on-secondary-container px-1.5 text-[10px] font-semibold leading-4 text-secondary-container tabular-nums"
            >{{ gis.selected.value.length }}</span
          >
        </div>
      </div>
    </DialogRoot>
  </div>
</template>

<style scoped>
.location-map {
  container-type: inline-size;
  --map-controls-bottom: var(--map-mobile-controls-bottom, calc(var(--mobile-navigation-pill-height, 56px) + env(safe-area-inset-bottom, 0px) + 1.75rem));
  --map-controls-left: max(1rem, env(safe-area-inset-left, 0px));
  --map-controls-right: max(1rem, env(safe-area-inset-right, 0px));
}
.location-map {
  --map-profile-highlight: #00796b;
}
:global(.dark) .location-map {
  --map-profile-highlight: #70e2cd;
}
.location-map:has(.map-helpers) {
  --map-profile-clearance: 9rem;
}
@media (max-width: 639px) {
  .map-toolbar:has(.map-profile-trigger) {
    padding-inline: 1rem;
  }
  .map-toolbar-row:has(.map-profile-trigger) {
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
.map-profile-toolbar-blur {
  position: absolute;
  z-index: 499;
  pointer-events: none;
  inset: auto 0 0;
  height: calc(var(--map-controls-bottom) + var(--map-profile-clearance, 6rem) + var(--map-keyboard-offset, 0px));
}
.map-profile-toolbar-blur::before,
.map-profile-toolbar-blur::after {
  content: '';
  position: absolute;
  inset: 0;
}
.map-profile-toolbar-blur::before {
  backdrop-filter: blur(6px);
  mask-image: linear-gradient(transparent, black 70%);
}
.map-profile-toolbar-blur::after {
  backdrop-filter: blur(14px);
  @apply bg-surface-container/[55%];
  mask-image: linear-gradient(transparent 15%, black);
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
.map-location-trigger,
.map-legend-trigger {
  min-height: var(--map-control-size);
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
.map-layers-button {
  -webkit-tap-highlight-color: transparent;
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
  box-shadow: 0 12px 36px rgb(var(--md-sys-color-shadow) / 0.28);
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
  max-height: min(26rem, 42svh, calc(100svh - var(--map-controls-bottom) - env(safe-area-inset-top, 0px) - 8rem));
}
@media (min-width: theme('screens.lg')) {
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
.legend-content {
  overflow: hidden;
}
.legend-content:not(.map-drawer)[data-state='open'] {
  animation: legend-expand 400ms cubic-bezier(0.16, 1, 0.3, 1);
}
.legend-content:not(.map-drawer)[data-state='closed'] {
  animation: legend-collapse 350ms cubic-bezier(0.16, 1, 0.3, 1);
}
@keyframes legend-expand {
  from {
    height: 0;
    opacity: 0;
  }
  to {
    height: var(--reka-collapsible-content-height);
    opacity: 1;
  }
}
@keyframes legend-collapse {
  from {
    height: var(--reka-collapsible-content-height);
    opacity: 1;
  }
  to {
    height: 0;
    opacity: 0;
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
  background: linear-gradient(to bottom, rgb(0 0 0 / 0.12), transparent 70%), linear-gradient(to bottom, rgb(var(--md-sys-color-surface) / 0.72), rgb(var(--md-sys-color-surface) / 0));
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
    background: rgb(var(--md-sys-color-surface));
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
  background: rgb(var(--md-sys-color-surface-container-lowest));
  color: rgb(var(--md-sys-color-on-surface));
}
.location-popup .leaflet-popup-content {
  margin: 1rem;
}
.location-popup a.leaflet-popup-close-button {
  color: rgb(var(--md-sys-color-on-surface));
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
  font-family: 'Geist Sans', ui-sans-serif, system-ui, sans-serif;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.gis-popup-title {
  @apply px-4 py-3 pr-14 text-base font-semibold;
}
.gis-popup a.leaflet-popup-close-button {
  @apply right-1 top-1 grid size-9 place-items-center rounded-full text-xl leading-none hover:bg-on-surface/[8%] focus-visible:outline focus-visible:outline-primary;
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
.public-map-viewport .map-secondary-controls {
  z-index: 499;
}
@media (min-width: theme('screens.lg')) {
  .public-map-viewport .map-secondary-controls {
    padding-bottom: calc(var(--map-control-size) + 0.5rem);
  }
  .map-public-search {
    position: absolute;
    right: calc(50cqw - var(--map-controls-right) - 11rem);
    bottom: calc(-1 * (var(--map-control-size) + 0.5rem));
    width: 22rem;
  }
}
.map-drawer-trigger {
  @apply relative z-10 rounded-full bg-surface-container-highest text-base font-normal text-on-surface shadow-md;
}
.map-drawer {
  @apply absolute inset-x-0 overflow-hidden bg-surface-container-low text-on-surface shadow-lg;
  bottom: var(--map-drawer-overlap);
  border-radius: var(--map-drawer-overlap) var(--map-drawer-overlap) 0 0;
}
.map-drawer-surface {
  padding: 0.375rem 0.375rem calc(var(--map-drawer-overlap) + 0.375rem);
}
.map-drawer .legend-items {
  border-bottom: 0;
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
.public-map-viewport .map-toolbar {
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

import type { Feature } from 'geojson'
import type { PathOptions } from 'leaflet'
import type { RemixIconName } from '@southneuhof/loom'
import {
  evacuationKinds,
  evacuationSupportingDatasets,
  hazardLegend,
  isProgeoDataset,
  landUseLegend,
  progeoDatasets,
  vulnerabilityClasses,
  vulnerabilityDatasets,
  type ProgeoCode,
} from '@kalongan/gis'

type PointDataset = Extract<(typeof progeoDatasets | typeof evacuationSupportingDatasets)[number], { geometry: 'point' }>['code']
type LegendEntry = { label: string; color: string } & ({ symbol: 'point'; icon: RemixIconName } | { symbol?: 'line' | 'outline' })

const evacuationStyles = {
  'longsor-tes': { label: 'Rute Titik Longsor ke TES', color: '#c2410c', symbol: 'line' },
  'tes-tea': { label: 'Rute TES ke TEA', color: '#1d4ed8', symbol: 'line' },
  tes: { label: 'Titik Evakuasi Sementara (TES)', color: '#047857', symbol: 'point', icon: 'flag' },
  tea: { label: 'Titik Evakuasi Akhir (TEA)', color: '#7e22ce', symbol: 'point', icon: 'home-heart' },
} satisfies Record<(typeof evacuationKinds)[number], LegendEntry>

const evacuationLayerKinds = new Map<string, (typeof evacuationKinds)[number]>([
  ['rute-longsor-tes', 'longsor-tes'],
  ['rute-tes-tea', 'tes-tea'],
  ['titik-evakuasi-sementara', 'tes'],
  ['titik-evakuasi-akhir', 'tea'],
])

const pointIcons = {
  'rambu-jalur-evakuasi': 'signpost',
  'rambu-peringatan': 'alarm-warning',
  'titik-longsor': 'landscape',
  'fasilitas-kesehatan': 'first-aid-kit',
  'fasilitas-pendidikan': 'school',
  masjid: 'moon-clear',
  posyandu: 'parent',
  puskesmas: 'hospital',
  umkm: 'store-2',
} satisfies Record<PointDataset, RemixIconName>

export function evacuationStyle(feature?: Feature) {
  const kind = evacuationKinds.find((value) => value === feature?.properties?.kind)
  return kind ? evacuationStyles[kind] : undefined
}

export function evacuationFilter(id: string) {
  const kind = evacuationLayerKinds.get(id)
  return kind ? (feature: Feature) => feature.properties?.kind === kind : undefined
}

export function isEvacuationLayer(id: string) {
  return id === 'jalur-evakuasi' || evacuationLayerKinds.has(id)
}

const capacityLegend = [
  { label: 'Rendah', color: '#dc2626' },
  { label: 'Sedang', color: '#eab308' },
  { label: 'Tinggi', color: '#16a34a' },
  { label: 'Tidak tersedia', color: '#64748b' },
]
export const populationLegend = [
  { label: '0 jiwa', color: '#e2e8f0' },
  { label: '1–10 jiwa', color: '#93c5fd' },
  { label: '11–100 jiwa', color: '#3b82f6' },
  { label: '101–1.000 jiwa', color: '#1d4ed8' },
  { label: 'Lebih dari 1.000 jiwa', color: '#172554' },
  { label: 'Tidak tersedia', color: '#64748b' },
]
const supportingColors = {
  'rambu-jalur-evakuasi': '#0e7490',
  'rambu-peringatan': '#b45309',
  'titik-longsor': '#b91c1c',
  'jaringan-jalan': '#64748b',
  'fasilitas-kesehatan': '#0d9488',
  'fasilitas-pendidikan': '#2563eb',
  masjid: '#6d28d9',
  'batas-administrasi': '#0369a1',
} satisfies Record<(typeof evacuationSupportingDatasets)[number]['code'], string>

const progeoColors = {
  'dusun-demografi': '#0f766e',
  'dusun-komoditas': '#7e22ce',
  'dusun-pertanian': '#15803d',
  posyandu: '#0369a1',
  puskesmas: '#be185d',
  umkm: '#a16207',
} satisfies Record<ProgeoCode, string>

const cropLegends = new Map([
  ['pertanian', landUseLegend.filter(({ label }) => ['Ladang', 'Sawah Irigasi', 'Sawah Tadah Hujan'].includes(label))],
  ['perkebunan', landUseLegend.filter(({ label }) => label === 'Perkebunan')],
])

export function cropFilter(id: string) {
  const entries = cropLegends.get(id)
  return entries ? (feature: Feature) => entries.some(({ label }) => label === feature.properties?.landUse) : undefined
}

export function gisPane(id: string) {
  if (cropLegends.has(id)) return 'gis-crops'
  if (isEvacuationLayer(id)) return 'gis-routes'
  if (id === 'jaringan-jalan') return 'gis-roads'
  return 'gis-polygons'
}

export function gisLegend(id: string): LegendEntry[] {
  if (id === 'batas-dusun') return [{ label: 'Batas Dusun', color: '#9a3412', symbol: 'outline' }]
  const evacuationKind = evacuationLayerKinds.get(id)
  if (evacuationKind) return [evacuationStyles[evacuationKind]]
  if (id === 'jalur-evakuasi') return Object.values(evacuationStyles)
  if (id === 'kapasitas') return capacityLegend
  if (id === 'bahaya' || vulnerabilityDatasets.some(({ code }) => code === id)) return hazardLegend
  const crops = cropLegends.get(id)
  if (crops) return crops
  if (id === 'penggunaan-lahan') return landUseLegend
  if (id === 'estimasi-penduduk') return populationLegend
  const progeo = progeoDatasets.find(({ code }) => code === id)
  if (progeo) {
    const entry = { label: progeo.name, color: progeoColors[progeo.code] }
    return [progeo.geometry === 'point' ? { ...entry, symbol: 'point', icon: pointIcons[progeo.code] } : entry]
  }
  const supporting = evacuationSupportingDatasets.find(({ code }) => code === id)
  if (supporting) {
    const entry = { label: supporting.name, color: supportingColors[supporting.code] }
    return [supporting.geometry === 'point' ? { ...entry, symbol: 'point', icon: pointIcons[supporting.code] } : { ...entry, symbol: supporting.geometry === 'line' ? 'line' : undefined }]
  }
  return [
    {
      label: id === 'area-longsor' ? 'Area longsor' : id === 'area-terdampak' ? 'Area terdampak' : 'Batas persil',
      color: id === 'area-longsor' ? '#c2410c' : id === 'area-terdampak' ? '#be123c' : '#475569',
    },
  ]
}

export function gisStyle(id: string, feature?: Feature): PathOptions {
  if (isEvacuationLayer(id)) {
    const style = evacuationStyle(feature)
    return style?.symbol === 'point' ? { color: '#fff', weight: 2, fillColor: style.color, fillOpacity: 1 } : { color: style?.color, weight: 4 }
  }
  const entries = gisLegend(id)
  const properties = feature?.properties
  let entry = entries[0]
  if (entries === hazardLegend || entries === capacityLegend) {
    const classification = properties?.hazardClass ?? properties?.vulnerabilityClass ?? properties?.capacityClass
    const index = vulnerabilityClasses.findIndex((level) => level === classification)
    entry = entries[index < 0 ? vulnerabilityClasses.length : index]
  }
  if (id === 'penggunaan-lahan' || cropLegends.has(id)) entry = entries.find((item) => item.label === properties?.landUse) ?? landUseLegend[landUseLegend.length - 1]
  if (id === 'estimasi-penduduk') {
    const value = properties?.estimatedPopulation
    entry = populationLegend[typeof value !== 'number' ? 5 : value === 0 ? 0 : value <= 10 ? 1 : value <= 100 ? 2 : value <= 1000 ? 3 : 4]
  }
  if (entry.symbol === 'point') return { color: '#fff', weight: 2, fillColor: entry.color, fillOpacity: 1 }
  if (entry.symbol === 'outline') return { color: entry.color, weight: 2, dashArray: '6 4', fillOpacity: 0 }
  const outline = id === 'persil-tanah' || id === 'batas-administrasi'
  return { color: entry.color, weight: outline ? 1 : 2, fillOpacity: outline ? 0 : isProgeoDataset(id) ? 0.2 : 0.4 }
}

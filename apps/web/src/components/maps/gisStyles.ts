import type { Feature } from 'geojson'
import type { PathOptions } from 'leaflet'
import {
  evacuationKinds,
  evacuationSupportingDatasets,
  isGisTileDataset,
  isProgeoDataset,
  landUseLegend,
  progeoDatasets,
  vulnerabilityClasses,
  vulnerabilityDatasets,
  type ProgeoCode,
} from '@southneuhof/api/src/routes/(authenticated)/gis-data/schema.ts'

const evacuationStyles = {
  'longsor-tes': { label: 'Rute dari longsor ke TES', color: '#c2410c', symbol: 'line' },
  'tes-tea': { label: 'Rute dari TES ke TEA', color: '#1d4ed8', symbol: 'line' },
  tes: { label: 'Titik Evakuasi Sementara (TES)', color: '#047857', symbol: 'point' },
  tea: { label: 'Titik Evakuasi Akhir (TEA)', color: '#7e22ce', symbol: 'point' },
} satisfies Record<(typeof evacuationKinds)[number], { label: string; color: string; symbol: 'line' | 'point' }>

export function evacuationStyle(feature?: Feature) {
  const kind = evacuationKinds.find((value) => value === feature?.properties?.kind)
  return kind ? evacuationStyles[kind] : undefined
}
export const hazardLegend = [
  { label: 'Rendah', color: '#16a34a' },
  { label: 'Sedang', color: '#eab308' },
  { label: 'Tinggi', color: '#dc2626' },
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
  masjid: '#6d28d9',
  'batas-administrasi': '#0369a1',
} satisfies Record<(typeof evacuationSupportingDatasets)[number]['code'], string>

const progeoColors = {
  'dusun-demografi': '#0f766e',
  'dusun-komoditas': '#7e22ce',
  posyandu: '#0369a1',
  puskesmas: '#be185d',
} satisfies Record<ProgeoCode, string>

export function gisPane(id: string) {
  if (id === 'jalur-evakuasi') return 'gis-routes'
  if (id === 'jaringan-jalan') return 'gis-roads'
  return 'gis-polygons'
}

export function gisLegend(id: string): { label: string; color: string; symbol?: 'line' | 'point' | 'outline'; dashed?: boolean }[] {
  if (id === 'batas-dusun') return [{ label: 'Batas Dusun', color: '#9a3412', symbol: 'outline', dashed: true }]
  if (id === 'jalur-evakuasi') return Object.values(evacuationStyles)
  if (id === 'bahaya' || vulnerabilityDatasets.some(({ code }) => code === id)) return hazardLegend
  if (id === 'penggunaan-lahan') return landUseLegend
  if (id === 'estimasi-penduduk') return populationLegend
  const progeo = progeoDatasets.find(({ code }) => code === id)
  if (progeo) return [{ label: progeo.name, color: progeoColors[progeo.code], symbol: progeo.geometry === 'point' ? 'point' : undefined }]
  const supporting = evacuationSupportingDatasets.find(({ code }) => code === id)
  if (supporting) {
    return [
      {
        label: supporting.name,
        color: supportingColors[supporting.code],
        symbol: supporting.code === 'batas-administrasi' ? 'outline' : supporting.geometry,
      },
    ]
  }
  return [
    {
      label: id === 'area-longsor' ? 'Area longsor' : id === 'area-terdampak' ? 'Area terdampak' : 'Batas persil',
      color: id === 'area-longsor' ? '#c2410c' : id === 'area-terdampak' ? '#be123c' : '#475569',
      symbol: id === 'persil-tanah' ? 'outline' : undefined,
    },
  ]
}
export function gisStyle(id: string, feature?: Feature): PathOptions {
  if (id === 'jalur-evakuasi') {
    const style = evacuationStyle(feature)
    return style?.symbol === 'point' ? { color: '#fff', weight: 2, fillColor: style.color, fillOpacity: 1 } : { color: style?.color, weight: 4 }
  }
  const entries = gisLegend(id)
  const properties = feature?.properties
  let entry = entries[0]
  if (entries === hazardLegend) {
    const classification = properties?.hazardClass ?? properties?.vulnerabilityClass
    const index = vulnerabilityClasses.findIndex((level) => level === classification)
    entry = hazardLegend[index < 0 ? vulnerabilityClasses.length : index]
  }
  if (id === 'penggunaan-lahan') entry = landUseLegend.find((item) => item.label === properties?.landUse) ?? landUseLegend[landUseLegend.length - 1]
  if (id === 'estimasi-penduduk') {
    const value = properties?.estimatedPopulation
    entry = populationLegend[typeof value !== 'number' ? 5 : value === 0 ? 0 : value <= 10 ? 1 : value <= 100 ? 2 : value <= 1000 ? 3 : 4]
  }
  if (entry.symbol === 'point') return { color: '#fff', weight: 2, fillColor: entry.color, fillOpacity: 1 }
  if (id === 'batas-dusun') return { color: entry.color, weight: 2, opacity: 0.92, dashArray: '6 4', fillOpacity: 0 }
  const outline = entry.symbol === 'outline'
  return { color: entry.color, weight: outline ? 1 : 2, fillOpacity: outline ? 0 : isProgeoDataset(id) ? 0.2 : 0.4 }
}

export interface GisLayerPreview {
  kind: 'point' | 'line' | 'polygon' | 'outline' | 'scale' | 'raster'
  colors: readonly string[]
  dashed?: boolean
}

export function gisLayerPreview(id: string): GisLayerPreview {
  if (isGisTileDataset(id)) {
    return {
      kind: 'raster',
      colors: [landUseLegend[2]!.color, landUseLegend[8]!.color, landUseLegend[6]!.color, landUseLegend[12]!.color],
    }
  }
  if (id === 'jalur-evakuasi') {
    return {
      kind: 'line',
      colors: [evacuationStyles['longsor-tes'].color, evacuationStyles['tes-tea'].color],
    }
  }
  if (id === 'penggunaan-lahan') {
    return {
      kind: 'scale',
      colors: [landUseLegend[2]!.color, landUseLegend[8]!.color, landUseLegend[6]!.color, landUseLegend[12]!.color],
    }
  }
  if (id === 'estimasi-penduduk') {
    return {
      kind: 'scale',
      colors: populationLegend.slice(0, 5).map((entry) => entry.color),
    }
  }
  const entries = gisLegend(id)
  if (entries === hazardLegend) {
    return {
      kind: 'scale',
      colors: hazardLegend.slice(0, 3).map((entry) => entry.color),
    }
  }
  if (entries[0]!.symbol === 'outline') {
    return { kind: 'outline', colors: [entries[0]!.color], dashed: entries[0]!.dashed }
  }
  if (entries[0]!.symbol === 'point') {
    return { kind: 'point', colors: [entries[0]!.color] }
  }
  if (entries[0]!.symbol === 'line') {
    return { kind: 'line', colors: [entries[0]!.color] }
  }
  return { kind: 'polygon', colors: [entries[0]!.color] }
}

export function gisLayerPreviewPresentation(id: string) {
  const preview = gisLayerPreview(id)
  if (preview.kind === 'scale') {
    return {
      kind: preview.kind,
      colors: preview.colors,
      className: 'h-3 w-4 rounded-sm border border-outline/40',
      style: { background: `linear-gradient(90deg, ${preview.colors.join(', ')})` },
    }
  }
  if (preview.kind === 'line') {
    return {
      kind: preview.kind,
      colors: preview.colors,
      className: 'h-1 w-4 rounded-full',
      style: preview.colors.length > 1 ? { background: `linear-gradient(90deg, ${preview.colors[0]} 0 50%, ${preview.colors[1]} 50% 100%)` } : { backgroundColor: preview.colors[0] },
    }
  }
  if (preview.kind === 'outline') {
    return {
      kind: preview.kind,
      colors: preview.colors,
      className: preview.dashed ? 'h-3 w-4 rounded-sm border-2 border-dashed' : 'h-3 w-4 rounded-sm border-2',
      style: { backgroundColor: 'transparent', borderColor: preview.colors[0] },
    }
  }
  if (preview.kind === 'point') {
    return {
      kind: preview.kind,
      colors: preview.colors,
      className: 'size-3 rounded-full border border-white/80 shadow-sm',
      style: { backgroundColor: preview.colors[0] },
    }
  }
  if (preview.kind === 'raster') {
    return { kind: preview.kind, colors: preview.colors, className: '', style: {} }
  }
  return {
    kind: preview.kind,
    colors: preview.colors,
    className: 'h-3 w-4 rounded-sm border',
    style: { backgroundColor: `${preview.colors[0]}55`, borderColor: preview.colors[0] },
  }
}

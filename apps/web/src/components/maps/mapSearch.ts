import { gisLayers, type GisIconName } from './gisCatalog'
import type { EwsStation } from './useEwsStations'

export interface SearchablePin {
  readonly id: string
  readonly name: string
  readonly description: string | null
  readonly latitude: number
  readonly longitude: number
}

export interface SearchableProgeoFeature {
  readonly key: string
  readonly code: string
  readonly title: string
  readonly subtitle: string
  readonly searchText: string
  readonly lat: number
  readonly lng: number
  readonly isPolygon: boolean
}

export type MapSearchResult =
  | {
      readonly id: string
      readonly kind: 'pin'
      readonly badge: string
      readonly icon: GisIconName
      readonly title: string
      readonly subtitle: string
      readonly pinId: string
      readonly lat: number
      readonly lng: number
      readonly disabled: false
    }
  | {
      readonly id: string
      readonly kind: 'ews'
      readonly badge: string
      readonly icon: GisIconName
      readonly title: string
      readonly subtitle: string
      readonly stationKey: string
      readonly lat: number
      readonly lng: number
      readonly disabled: false
    }
  | {
      readonly id: string
      readonly kind: 'progeo'
      readonly badge: string
      readonly icon: GisIconName
      readonly title: string
      readonly subtitle: string
      readonly featureKey: string
      readonly lat: number
      readonly lng: number
      readonly isPolygon: boolean
      readonly disabled: false
    }
  | {
      readonly id: string
      readonly kind: 'layer'
      readonly badge: string
      readonly icon: GisIconName
      readonly title: string
      readonly subtitle: string
      readonly layerId: string
      readonly layerCode: string
      readonly active: boolean
      readonly disabled: boolean
    }

const ewsTypeKeywords: Record<EwsStation['type'], string> = {
  flood: 'Flood Banjir',
  landslide: 'Landslide Longsor',
  tsunami: 'Tsunami',
}

const ewsStatusLabels: Record<EwsStation['statusCode'], string> = {
  normal: 'Normal and active',
  warning: 'Danger Bahaya',
  maintenance: 'Under repair Perbaikan',
  telemetry_inactive: 'Telemetry inactive',
  unknown: 'Unknown',
}

export function ewsStationSearchKey(station: Pick<EwsStation, 'type' | 'name' | 'latitude' | 'longitude'>) {
  return `${station.type}:${station.name}:${station.latitude}:${station.longitude}`
}

export function buildMapSearchResults(options: {
  query: string
  pins: readonly SearchablePin[]
  stations: readonly EwsStation[]
  progeoFeatures: readonly SearchableProgeoFeature[]
  availableCodes: readonly string[]
  selectedLayerIds: readonly string[]
}): MapSearchResult[] {
  const query = options.query.trim().toLowerCase()
  if (!query) return []

  const availableSet = new Set(options.availableCodes)
  const selectedSet = new Set(options.selectedLayerIds)

  const pinResults: MapSearchResult[] = options.pins
    .filter((pin) => `${pin.name} ${pin.description ?? ''}`.toLowerCase().includes(query))
    .slice(0, 6)
    .map((pin) => ({
      id: `pin:${pin.id}`,
      kind: 'pin',
      badge: 'Pin Lokasi',
      icon: 'map-pin',
      title: pin.name,
      subtitle: pin.description?.trim() || `${pin.latitude.toFixed(5)}, ${pin.longitude.toFixed(5)}`,
      pinId: pin.id,
      lat: pin.latitude,
      lng: pin.longitude,
      disabled: false,
    }))

  const ewsResults: MapSearchResult[] = options.stations
    .filter((station) => `${station.name} ${ewsTypeKeywords[station.type]} ${ewsStatusLabels[station.statusCode]}`.toLowerCase().includes(query))
    .slice(0, 6)
    .map((station) => {
      const stationKey = ewsStationSearchKey(station)
      return {
        id: `ews:${stationKey}`,
        kind: 'ews',
        badge: 'Stasiun EWS',
        icon: 'broadcast',
        title: station.name,
        subtitle: `${ewsTypeKeywords[station.type].split(' ')[0]} · ${station.statusCode}`,
        stationKey,
        lat: station.latitude,
        lng: station.longitude,
        disabled: false,
      }
    })

  const progeoResults: MapSearchResult[] = options.progeoFeatures
    .filter((feature) => feature.searchText.toLowerCase().includes(query))
    .slice(0, 6)
    .map((feature) => ({
      id: `progeo:${feature.key}`,
      kind: 'progeo',
      badge: feature.code === 'posyandu' ? 'Posyandu' : feature.code === 'puskesmas' ? 'Puskesmas' : 'Dusun',
      icon: feature.code === 'posyandu' || feature.code === 'puskesmas' ? 'hospital' : 'community',
      title: feature.title,
      subtitle: feature.subtitle,
      featureKey: feature.key,
      lat: feature.lat,
      lng: feature.lng,
      isPolygon: feature.isPolygon,
      disabled: false,
    }))

  const layerResults: MapSearchResult[] = gisLayers
    .filter((layer) => `${layer.label} ${layer.id} ${layer.code} ${layer.groupTitle} ${layer.subgroupTitle ?? ''}`.toLowerCase().includes(query))
    .sort((left, right) => {
      const leftAvail = availableSet.has(left.code) ? 0 : 1
      const rightAvail = availableSet.has(right.code) ? 0 : 1
      return leftAvail - rightAvail
    })
    .slice(0, 8)
    .map((layer) => {
      const available = availableSet.has(layer.code)
      const active = selectedSet.has(layer.id)
      const stateText = !available ? 'Belum diunggah' : active ? 'Aktif · Fokus peta' : 'Tampilkan lapisan'
      return {
        id: `layer:${layer.id}`,
        kind: 'layer',
        badge: 'Lapisan GIS',
        icon: 'stack',
        title: layer.label,
        subtitle: `${layer.groupTitle} · ${stateText}`,
        layerId: layer.id,
        layerCode: layer.code,
        active,
        disabled: !available,
      }
    })

  return [...pinResults, ...ewsResults, ...progeoResults, ...layerResults]
}

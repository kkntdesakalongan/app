import { gisDatasets, isGisTileDataset, type GisDatasetCode } from '@southneuhof/api/src/routes/(authenticated)/gis-data/schema.ts'
import type remixiconTags from '@southneuhof/loom/components/base/remixicon-tags'

export type GisIconName = (typeof remixiconTags)[number]
export type GisLayerId = (typeof gisDatasets)[number]['layers'][number]
export type GisGroupId = 'batas-wilayah' | 'bahaya' | 'keterpaparan' | 'kerentanan' | 'jalur-evakuasi' | 'tanah-musnah' | 'progeo'

export interface GisCatalogPlaceholder {
  readonly id: string
  readonly label: string
  readonly statusText: string
}

export interface GisCatalogSubgroup {
  readonly id: string
  readonly title: string
  readonly description?: string
  readonly collapsible: boolean
  readonly defaultExpanded: boolean
  readonly excludeFromBulkToggle?: boolean
  readonly layers?: readonly GisLayerId[]
  readonly subgroups?: readonly GisCatalogSubgroup[]
  readonly placeholders?: readonly GisCatalogPlaceholder[]
}

export interface GisCatalogGroup {
  readonly id: GisGroupId
  readonly title: string
  readonly drivePath: string
  readonly description: string
  readonly icon: GisIconName
  readonly defaultExpanded: boolean
  readonly layers?: readonly GisLayerId[]
  readonly subgroups?: readonly GisCatalogSubgroup[]
  readonly placeholders?: readonly GisCatalogPlaceholder[]
}

export interface GisLayerDefinition {
  readonly id: GisLayerId
  readonly code: GisDatasetCode
  readonly label: string
  readonly groupId: GisGroupId
  readonly groupTitle: string
  readonly subgroupId?: string
  readonly subgroupTitle?: string
  readonly ancestorCollapsibleSubgroupIds: readonly string[]
  readonly kind: 'vector' | 'raster'
  readonly excludeFromBulkToggle: boolean
}

export interface GisFilteredSubgroup {
  readonly id: string
  readonly title: string
  readonly description?: string
  readonly collapsible: boolean
  readonly defaultExpanded: boolean
  readonly excludeFromBulkToggle?: boolean
  readonly layers: readonly GisLayerDefinition[]
  readonly subgroups: readonly GisFilteredSubgroup[]
  readonly placeholders: readonly GisCatalogPlaceholder[]
}

export interface GisFilteredGroup {
  readonly id: GisGroupId
  readonly title: string
  readonly drivePath: string
  readonly description: string
  readonly icon: GisIconName
  readonly defaultExpanded: boolean
  readonly layers: readonly GisLayerDefinition[]
  readonly subgroups: readonly GisFilteredSubgroup[]
  readonly placeholders: readonly GisCatalogPlaceholder[]
}

const layerLabels: Partial<Record<GisLayerId, string>> = {
  'penggunaan-lahan': 'Penggunaan Lahan',
  'estimasi-penduduk': 'Estimasi Penduduk',
  'batas-dusun': 'Batas Dusun',
}

export const gisCatalogGroups = [
  {
    id: 'batas-wilayah',
    title: 'Batas Wilayah (Peta Dasar)',
    drivePath: 'Peta Dasar',
    description: 'Batas administratif wilayah desa dan dusun sebagai lapisan referensi dasar peta.',
    icon: 'map-2',
    defaultExpanded: false,
    layers: ['batas-administrasi', 'batas-dusun'],
  },
  {
    id: 'bahaya',
    title: 'Bahaya',
    drivePath: 'OUTPUT / BAHAYA',
    description: 'Sebaran tingkat bahaya longsor dan skoring interseksi raster.',
    icon: 'alert',
    defaultExpanded: false,
    layers: ['bahaya'],
    subgroups: [
      {
        id: 'bahaya-interseksi',
        title: 'Skoring & Interseksi (Raster)',
        description: 'Overlay raster PMTiles hasil skoring parameter bahaya.',
        collapsible: true,
        defaultExpanded: false,
        excludeFromBulkToggle: true,
        layers: ['intersection-4', 'intersection-6', 'intersection-7', 'intersection-9', 'intersection-11', 'intersection-13'],
      },
    ],
  },
  {
    id: 'keterpaparan',
    title: 'Keterpaparan',
    drivePath: 'OUTPUT / KETERPAPARAN',
    description: 'Tutupan penggunaan lahan dan estimasi sebaran penduduk permukiman.',
    icon: 'community',
    defaultExpanded: false,
    layers: ['penggunaan-lahan', 'estimasi-penduduk'],
  },
  {
    id: 'kerentanan',
    title: 'Kerentanan',
    drivePath: 'OUTPUT / KERENTANAN',
    description: 'Indeks kerentanan fisik bangunan dan fasilitas serta kerentanan lingkungan.',
    icon: 'shield-flash',
    defaultExpanded: false,
    subgroups: [
      {
        id: 'kerentanan-fisik-group',
        title: 'Kerentanan Fisik',
        collapsible: false,
        defaultExpanded: true,
        layers: ['kerentanan-fisik', 'fasilitas-kesehatan', 'fasilitas-umum', 'fasilitas-pendidikan', 'rumah'],
      },
      {
        id: 'kerentanan-lingkungan-group',
        title: 'Kerentanan Lingkungan',
        collapsible: false,
        defaultExpanded: true,
        layers: ['kerentanan-lingkungan', 'kelas-hutan', 'kelas-semak'],
      },
    ],
  },
  {
    id: 'jalur-evakuasi',
    title: 'Jalur Evakuasi',
    drivePath: 'OUTPUT / JALUR EVAKUASI',
    description: 'Rute evakuasi, titik kumpul TES/TEA, rambu, titik longsor, jaringan jalan, dan masjid.',
    icon: 'route',
    defaultExpanded: false,
    layers: ['jalur-evakuasi', 'rambu-jalur-evakuasi', 'rambu-peringatan', 'titik-longsor', 'jaringan-jalan', 'masjid'],
  },
  {
    id: 'tanah-musnah',
    title: 'Tanah Musnah',
    drivePath: 'OUTPUT / TANAH MUSNAH',
    description: 'Area longsor, wilayah terdampak, dan bidang persil tanah.',
    icon: 'landscape',
    defaultExpanded: false,
    layers: ['area-longsor', 'area-terdampak', 'persil-tanah'],
  },
  {
    id: 'progeo',
    title: 'Progeo (Profil Dusun & Kesehatan)',
    drivePath: 'PROGEO/',
    description: 'Profil demografi dusun, komoditas buah unggulan, posyandu, dan puskesmas.',
    icon: 'heart-pulse',
    defaultExpanded: false,
    layers: ['dusun-demografi', 'dusun-komoditas', 'posyandu', 'puskesmas'],
  },
] as const satisfies readonly GisCatalogGroup[]

type ExtractCatalogLayerId<T> = T extends {
  readonly layers?: readonly (infer L)[]
  readonly subgroups?: readonly (infer S)[]
}
  ? Extract<L, string> | ExtractCatalogLayerId<S>
  : T extends { readonly layers?: readonly (infer L)[] }
    ? Extract<L, string>
    : never

type CatalogLayerId = ExtractCatalogLayerId<(typeof gisCatalogGroups)[number]>
type MissingCatalogLayer = Exclude<GisLayerId, CatalogLayerId>
type ExtraCatalogLayer = Exclude<CatalogLayerId, GisLayerId>
const exhaustiveCatalogCheck: [MissingCatalogLayer, ExtraCatalogLayer] extends [never, never] ? true : never = true
void exhaustiveCatalogCheck

const datasetByLayerId = new Map<GisLayerId, { code: GisDatasetCode; name: string }>(
  gisDatasets.flatMap((dataset) => dataset.layers.map((layerId) => [layerId, { code: dataset.code, name: dataset.name }] as const))
)

function buildLayerDefinition(
  id: GisLayerId,
  group: GisCatalogGroup,
  subgroup: GisCatalogSubgroup | undefined,
  ancestorCollapsibleSubgroupIds: readonly string[],
  excludeFromBulkToggle: boolean
): GisLayerDefinition {
  const dataset = datasetByLayerId.get(id)
  if (!dataset) throw new Error(`Lapisan GIS tidak ditemukan pada skema: ${id}`)
  const raster = isGisTileDataset(dataset.code)
  return {
    id,
    code: dataset.code,
    label: layerLabels[id] ?? dataset.name,
    groupId: group.id,
    groupTitle: group.title,
    subgroupId: subgroup?.id,
    subgroupTitle: subgroup?.title,
    ancestorCollapsibleSubgroupIds,
    kind: raster ? 'raster' : 'vector',
    excludeFromBulkToggle: excludeFromBulkToggle || raster,
  }
}

function collectNodeLayers(
  node: {
    readonly layers?: readonly GisLayerId[]
    readonly subgroups?: readonly GisCatalogSubgroup[]
    readonly excludeFromBulkToggle?: boolean
  },
  group: GisCatalogGroup,
  subgroup: GisCatalogSubgroup | undefined,
  ancestorCollapsibleIds: readonly string[],
  parentExcluded: boolean
): GisLayerDefinition[] {
  const excluded = parentExcluded || Boolean(node.excludeFromBulkToggle)
  const direct = (node.layers ?? []).map((id) => buildLayerDefinition(id, group, subgroup, ancestorCollapsibleIds, excluded))
  const nested = (node.subgroups ?? []).flatMap((child) => {
    const nextCollapsible = child.collapsible ? [...ancestorCollapsibleIds, child.id] : ancestorCollapsibleIds
    return collectNodeLayers(child, group, child, nextCollapsible, excluded)
  })
  return [...direct, ...nested]
}

export const gisLayers: readonly GisLayerDefinition[] = gisCatalogGroups.flatMap((group) => collectNodeLayers(group, group, undefined, [], false))

const layerById = new Map<GisLayerId, GisLayerDefinition>(gisLayers.map((layer) => [layer.id, layer]))

function resolveSubgroup(subgroup: GisCatalogSubgroup, group: GisCatalogGroup): GisFilteredSubgroup {
  return {
    id: subgroup.id,
    title: subgroup.title,
    description: subgroup.description,
    collapsible: subgroup.collapsible,
    defaultExpanded: subgroup.defaultExpanded,
    excludeFromBulkToggle: subgroup.excludeFromBulkToggle,
    layers: (subgroup.layers ?? []).map((id) => layerById.get(id)!),
    subgroups: (subgroup.subgroups ?? []).map((child) => resolveSubgroup(child, group)),
    placeholders: subgroup.placeholders ?? [],
  }
}

export const gisResolvedCatalog: readonly GisFilteredGroup[] = (gisCatalogGroups as readonly GisCatalogGroup[]).map((group) => ({
  id: group.id,
  title: group.title,
  drivePath: group.drivePath,
  description: group.description,
  icon: group.icon,
  defaultExpanded: group.defaultExpanded,
  layers: (group.layers ?? []).map((id) => layerById.get(id)!),
  subgroups: (group.subgroups ?? []).map((child) => resolveSubgroup(child, group)),
  placeholders: group.placeholders ?? [],
}))

export function collectGroupLayers(group: GisFilteredGroup): GisLayerDefinition[] {
  const fromSubgroups = (subgroups: readonly GisFilteredSubgroup[]): GisLayerDefinition[] => subgroups.flatMap((subgroup) => [...subgroup.layers, ...fromSubgroups(subgroup.subgroups)])
  return [...group.layers, ...fromSubgroups(group.subgroups)]
}

export function collectGroupBulkToggleLayers(group: GisFilteredGroup): GisLayerDefinition[] {
  return collectGroupLayers(group).filter((layer) => !layer.excludeFromBulkToggle)
}

function matchesText(query: string, ...values: (string | undefined)[]): boolean {
  return values.some((value) => value?.toLowerCase().includes(query))
}

function filterSubgroup(subgroup: GisFilteredSubgroup, query: string): GisFilteredSubgroup | null {
  if (matchesText(query, subgroup.title, subgroup.description)) return subgroup
  const layers = subgroup.layers.filter((layer) => matchesText(query, layer.label, layer.id, layer.code))
  const placeholders = subgroup.placeholders.filter((placeholder) => matchesText(query, placeholder.label, placeholder.statusText))
  const subgroups = subgroup.subgroups.map((child) => filterSubgroup(child, query)).filter((child): child is GisFilteredSubgroup => child !== null)
  if (!layers.length && !placeholders.length && !subgroups.length) return null
  return {
    ...subgroup,
    layers,
    placeholders,
    subgroups,
  }
}

export function filterGisCatalog(rawQuery: string): readonly GisFilteredGroup[] {
  const query = rawQuery.trim().toLowerCase()
  if (!query) return gisResolvedCatalog
  const filtered: GisFilteredGroup[] = []
  for (const group of gisResolvedCatalog) {
    if (matchesText(query, group.title, group.drivePath)) {
      filtered.push(group)
      continue
    }
    const layers = group.layers.filter((layer) => matchesText(query, layer.label, layer.id, layer.code))
    const placeholders = group.placeholders.filter((placeholder) => matchesText(query, placeholder.label, placeholder.statusText))
    const subgroups = group.subgroups.map((subgroup) => filterSubgroup(subgroup, query)).filter((subgroup): subgroup is GisFilteredSubgroup => subgroup !== null)
    if (layers.length || placeholders.length || subgroups.length) {
      filtered.push({
        ...group,
        layers,
        placeholders,
        subgroups,
      })
    }
  }
  return filtered
}

export function isGisGroupId(value: string): value is GisGroupId {
  return gisCatalogGroups.some((group) => group.id === value)
}

export function resolvePresetActivation(options: { preset?: string | null; layers?: readonly string[]; availableCodes: readonly string[] }): {
  expandedGroups: GisGroupId[]
  expandedSubgroups: string[]
  layers: GisLayerDefinition[]
} {
  const availableSet = new Set(options.availableCodes)
  const expandedGroupSet = new Set<GisGroupId>()
  const expandedSubgroupSet = new Set<string>()
  const activated = new Map<GisLayerId, GisLayerDefinition>()

  const preset = options.preset?.trim()
  if (preset && isGisGroupId(preset)) {
    expandedGroupSet.add(preset)
    const group = gisResolvedCatalog.find((entry) => entry.id === preset)
    if (group) {
      for (const layer of collectGroupBulkToggleLayers(group)) {
        if (availableSet.has(layer.code)) activated.set(layer.id, layer)
      }
    }
  }

  for (const rawToken of options.layers ?? []) {
    const token = rawToken.trim()
    if (!token) continue
    const matchesById = gisLayers.filter((layer) => layer.id === token)
    const matched = matchesById.length ? matchesById : gisLayers.filter((layer) => layer.code === token)
    for (const layer of matched) {
      expandedGroupSet.add(layer.groupId)
      for (const subgroupId of layer.ancestorCollapsibleSubgroupIds) {
        expandedSubgroupSet.add(subgroupId)
      }
      if (availableSet.has(layer.code)) activated.set(layer.id, layer)
    }
  }

  return {
    expandedGroups: [...expandedGroupSet],
    expandedSubgroups: [...expandedSubgroupSet],
    layers: [...activated.values()],
  }
}

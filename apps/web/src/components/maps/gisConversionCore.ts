import initSqlJs from 'sql.js'
import proj4 from 'proj4'
import shp from 'shpjs'
import { z } from 'zod/v4'
import {
  capacityProperties,
  evacuationDefaultTables,
  evacuationKinds,
  evacuationSupportingDatasets,
  gisCodeSchema,
  gisColumnMappings,
  gisDatasetUpdateSchema,
  gisDefaultLayerName,
  gisGeometrySchema,
  isGisTileDataset,
  isProgeoDataset,
  progeoProperties,
  vulnerabilityClasses,
  vulnerabilityDatasets,
  type GisDatasetCode,
  type GisFeatureCollection,
} from '@kalongan/gis'

export type { GisFeatureCollection } from '@kalongan/gis'

type Geometry = z.infer<typeof gisGeometrySchema>
type Position = [number, number]
type EvacuationKind = (typeof evacuationKinds)[number]

export interface GisRawFeature {
  id?: string | number
  geometry: Geometry
  properties: Record<string, unknown>
}

export interface ParsedGisLayer {
  name: string
  columns: string[]
  features: GisRawFeature[]
}

export interface ParsedGisFile {
  filename: string
  layers: ParsedGisLayer[]
}

export interface GisLayerSummary {
  name: string
  columns: string[]
  featureCount: number
}

export interface GisInspection {
  layers: GisLayerSummary[]
  defaultLayer?: string
  defaultEvacuationLayers?: Partial<Record<EvacuationKind, string>>
  defaultColumns: Record<string, string | null>
}

export interface GisConversionSelection {
  layer?: string | null
  evacuationLayers?: Partial<Record<EvacuationKind, string | null>>
  columns?: Record<string, string | null | undefined>
}

const inputFeature = z.object({
  type: z.literal('Feature'),
  id: z.union([z.number(), z.string()]).optional(),
  geometry: gisGeometrySchema,
  properties: z.record(z.string(), z.unknown()).nullable(),
})
const collection = z.object({
  type: z.literal('FeatureCollection'),
  features: z.array(inputFeature).min(1).max(50000),
})

const nullableText = z.string().nullable()
const nullableNumber = z.number().finite().nonnegative().nullable()
const parcelIdentity = z.union([z.string(), z.number().finite(), z.null()])
const hazardClass = z.enum(vulnerabilityClasses)

const utm49South = proj4('EPSG:32749', 'EPSG:4326')
const utmPosition = z.tuple([z.number(), z.number()]).transform((point) => utm49South.forward(point))
const utmLine = z.array(utmPosition).min(2)
const utmPolygon = z.array(z.array(utmPosition))
const utmGeometry = z.discriminatedUnion('type', [
  z.object({ type: z.literal('Point'), coordinates: utmPosition }),
  z.object({ type: z.literal('LineString'), coordinates: utmLine }),
  z.object({ type: z.literal('MultiLineString'), coordinates: z.array(utmLine).min(1) }),
  z.object({ type: z.literal('Polygon'), coordinates: utmPolygon }),
  z.object({ type: z.literal('MultiPolygon'), coordinates: z.array(utmPolygon) }),
])
const namedCrs = z.object({ type: z.literal('name'), properties: z.object({ name: z.string() }) })
const inheritedCrs = z.never({ error: 'Tentukan sistem koordinat pada koleksi GeoJSON.' }).optional()

function matchName(candidates: readonly string[], available: readonly string[]) {
  for (const candidate of candidates) {
    if (available.includes(candidate)) return candidate
  }
  for (const candidate of candidates) {
    const lower = candidate.toLowerCase()
    const match = available.find((item) => item.toLowerCase() === lower)
    if (match) return match
  }
  return undefined
}

function collectColumns(features: readonly { properties: Record<string, unknown> | null }[], initial: readonly string[] = []) {
  const columns = new Set<string>(initial)
  for (const feature of features) {
    if (!feature.properties) continue
    for (const key of Object.keys(feature.properties)) columns.add(key)
  }
  return [...columns]
}

function sourceName(properties: Record<string, unknown>, field?: string | null) {
  const value = field ? properties[field] : null
  return typeof value === 'string' ? value.trim() || null : null
}

function readColumnValue(properties: Record<string, unknown>, column: string | null | undefined, label: string, required: boolean) {
  if (!column) {
    if (required) throw new Error(`Pilih kolom untuk ${label}.`)
    return null
  }
  if (!(column in properties)) {
    if (required) throw new Error(`Kolom ${column} tidak ditemukan.`)
    return null
  }
  return properties[column]
}

function parseNullableClass(raw: unknown): (typeof vulnerabilityClasses)[number] | null {
  if (raw === null || raw === undefined) return null
  if (typeof raw === 'number') {
    if (Number.isNaN(raw)) return null
    if (raw === 1 || raw === 2 || raw === 3) return vulnerabilityClasses[raw - 1]
    throw new Error('Nilai kelas harus RENDAH, SEDANG, TINGGI, atau 1 sampai 3.')
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (trimmed === '') return null
    if (trimmed === '1' || trimmed === '2' || trimmed === '3') return vulnerabilityClasses[Number(trimmed) - 1]
    const upper = trimmed.toUpperCase()
    if ((vulnerabilityClasses as readonly string[]).includes(upper)) return upper as (typeof vulnerabilityClasses)[number]
  }
  throw new Error('Nilai kelas harus RENDAH, SEDANG, TINGGI, atau 1 sampai 3.')
}

function parseNullableScore(raw: unknown) {
  if (raw === null || raw === undefined) return null
  if (typeof raw === 'number') return Number.isNaN(raw) ? null : raw
  throw new Error('Skor kapasitas harus berupa angka.')
}

function parseNullableText(raw: unknown) {
  if (raw === null || raw === undefined) return null
  return nullableText.parse(raw)
}

function parseNullableNonNegative(raw: unknown) {
  if (raw === null || raw === undefined) return null
  if (typeof raw === 'number' && Number.isNaN(raw)) return null
  return nullableNumber.parse(raw)
}

function readGeometry(bytes: Uint8Array, project: (point: Position) => Position): Geometry {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes[0] !== 71 || bytes[1] !== 80 || bytes[2] !== 0 || bytes[3] & 48) throw new Error('Geometri GeoPackage tidak didukung.')
  const envelope = (bytes[3] >> 1) & 7
  const envelopeSizes = [0, 32, 48, 48, 64]
  if (envelope > 4) throw new Error('Envelope GeoPackage tidak valid.')
  let offset = 8 + envelopeSizes[envelope]
  function uint(little: boolean) {
    const value = view.getUint32(offset, little)
    offset += 4
    return value
  }
  function point(little: boolean): Position {
    const x = view.getFloat64(offset, little)
    const y = view.getFloat64(offset + 8, little)
    offset += 16
    return project([x, y])
  }
  function readMany<T>(little: boolean, readItem: () => T): T[] {
    const count = uint(little)
    if (count > 1000000) throw new Error('Geometri terlalu besar.')
    const items: T[] = []
    for (let i = 0; i < count; i++) items.push(readItem())
    return items
  }
  function readType(): [number, boolean] {
    const order = view.getUint8(offset++)
    if (order !== 0 && order !== 1) throw new Error('Urutan byte geometri tidak valid.')
    const little = order === 1
    const type = uint(little)
    return [type, little]
  }
  const readLine = (little: boolean) => readMany(little, () => point(little))
  const readPolygon = (little: boolean) => readMany(little, () => readLine(little))
  function readParts<T>(little: boolean, expectedType: number, readPart: (partLittle: boolean) => T): T[] {
    return readMany(little, () => {
      const [type, partLittle] = readType()
      if (type !== expectedType) throw new Error('Bagian geometri GeoPackage tidak valid.')
      return readPart(partLittle)
    })
  }
  const [type, little] = readType()
  switch (type) {
    case 1:
      return { type: 'Point', coordinates: point(little) }
    case 2:
      return { type: 'LineString', coordinates: readLine(little) }
    case 3:
      return { type: 'Polygon', coordinates: readPolygon(little) }
    case 5:
      return { type: 'MultiLineString', coordinates: readParts(little, 2, readLine) }
    case 6:
      return { type: 'MultiPolygon', coordinates: readParts(little, 3, readPolygon) }
    default:
      throw new Error('Tipe geometri GeoPackage tidak didukung.')
  }
}

function readGeoJsonLayer(bytes: ArrayBuffer, filename: string): ParsedGisLayer {
  let raw: unknown
  try {
    raw = JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    throw new Error('Berkas GeoJSON tidak valid.')
  }
  const { crs } = z.object({ crs: namedCrs.optional() }).parse(raw)
  const name = crs?.properties.name
  const projected = name === 'EPSG:32749' || name === 'urn:ogc:def:crs:EPSG::32749'
  if (name !== undefined && !projected && !['EPSG:4326', 'urn:ogc:def:crs:EPSG::4326', 'urn:ogc:def:crs:OGC:1.3:CRS84'].includes(name)) {
    throw new Error('Sistem koordinat GeoJSON tidak didukung.')
  }
  const featureSchema = inputFeature.extend({
    crs: inheritedCrs,
    geometry: z.looseObject({ crs: inheritedCrs }).pipe(projected ? utmGeometry : gisGeometrySchema),
  })
  const parsed = collection.extend({ features: z.array(featureSchema).min(1).max(50000) }).parse(raw)
  return {
    name: filename,
    columns: collectColumns(parsed.features),
    features: parsed.features.map((feature) => ({
      id: feature.id,
      geometry: feature.geometry,
      properties: feature.properties ?? {},
    })),
  }
}

async function readGpkgLayers(bytes: ArrayBuffer, wasmUrl: string): Promise<ParsedGisLayer[]> {
  const SQL = await initSqlJs({ locateFile: () => wasmUrl })
  const db = new SQL.Database(new Uint8Array(bytes))
  try {
    const layers = db.exec('SELECT table_name, column_name, srs_id, z, m FROM gpkg_geometry_columns')[0]?.values ?? []
    if (layers.length === 0) throw new Error('GeoPackage tidak memiliki layer geometri.')
    const quote = (value: string) => '"' + value.replaceAll('"', '""') + '"'
    const parsedLayers: ParsedGisLayer[] = []
    for (const rowMeta of layers) {
      const [table, column, srs, zDimension, mDimension] = rowMeta
      if (typeof table !== 'string' || typeof column !== 'string' || zDimension !== 0 || mDimension !== 0) {
        throw new Error('Layer GeoPackage harus memiliki geometri dua dimensi.')
      }
      const definition = db.exec('SELECT definition FROM gpkg_spatial_ref_sys WHERE srs_id = ' + Number(srs))[0]?.values[0]?.[0]
      if (typeof definition !== 'string' || ![4326, 32749, 23835].includes(Number(srs))) {
        throw new Error('Sistem koordinat sumber belum didukung.')
      }
      const projection = proj4(definition, 'EPSG:4326')
      const tableColumns = (db.exec('PRAGMA table_info(' + quote(table) + ')')[0]?.values ?? []).map((info) => info[1]).filter((name): name is string => typeof name === 'string' && name !== column)
      const statement = db.prepare('SELECT * FROM ' + quote(table))
      const features: GisRawFeature[] = []
      try {
        while (statement.step()) {
          const row = statement.getAsObject()
          const blob = row[column]
          if (!(blob instanceof Uint8Array)) throw new Error('Geometri kosong tidak didukung.')
          const properties: Record<string, unknown> = {}
          for (const [key, value] of Object.entries(row)) {
            if (key !== column) properties[key] = value
          }
          const id = typeof row.fid === 'number' ? row.fid : features.length
          features.push({
            id,
            geometry: readGeometry(blob, (point) => projection.forward(point)),
            properties,
          })
        }
      } finally {
        statement.free()
      }
      parsedLayers.push({
        name: table,
        columns: collectColumns(features, tableColumns),
        features,
      })
    }
    return parsedLayers
  } finally {
    db.close()
  }
}

async function readShapefileLayers(bytes: ArrayBuffer, filename: string): Promise<ParsedGisLayer[]> {
  const result = await shp(bytes)
  const items = Array.isArray(result) ? result : [result]
  if (items.length === 0) throw new Error('ZIP tidak berisi shapefile.')
  const names = new Set<string>()
  return items.map((item, index) => {
    const parsed = collection.parse(item)
    const rawName = item.fileName?.split(/[/\\]/).at(-1) || filename || `layer-${index + 1}`
    let layerName = rawName
    let suffix = 2
    while (names.has(layerName)) {
      layerName = `${rawName} (${suffix++})`
    }
    names.add(layerName)
    return {
      name: layerName,
      columns: collectColumns(parsed.features),
      features: parsed.features.map((feature) => ({
        id: feature.id,
        geometry: feature.geometry,
        properties: feature.properties ?? {},
      })),
    }
  })
}

export async function parseGisBytes(bytes: ArrayBuffer, filename: string, wasmUrl: string): Promise<ParsedGisFile> {
  const extension = filename.split('.').pop()?.toLowerCase()
  if (extension === 'gpkg') {
    return { filename, layers: await readGpkgLayers(bytes, wasmUrl) }
  }
  if (extension === 'zip') {
    return { filename, layers: await readShapefileLayers(bytes, filename) }
  }
  if (extension === 'geojson' || extension === 'json') {
    return { filename, layers: [readGeoJsonLayer(bytes, filename)] }
  }
  throw new Error('Gunakan berkas GeoJSON, GeoPackage, atau ZIP shapefile.')
}

export function resolveDefaultColumns(code: GisDatasetCode, columns: readonly string[], multiLayerEvacuation = false) {
  const resolved: Record<string, string | null> = {}
  for (const field of gisColumnMappings(code, multiLayerEvacuation)) {
    resolved[field.key] = matchName(field.defaults, columns) ?? null
  }
  return resolved
}

export function inspectParsedGis(parsed: ParsedGisFile, inputCode: string): GisInspection {
  const code = gisCodeSchema.parse(inputCode)
  if (isGisTileDataset(code)) throw new Error('Dataset ubin peta memerlukan arsip .pmtiles.')
  const layers = parsed.layers.map((layer) => ({
    name: layer.name,
    columns: layer.columns,
    featureCount: layer.features.length,
  }))
  const layerNames = layers.map((layer) => layer.name)
  if (code === 'jalur-evakuasi' && layers.length > 1) {
    const defaultEvacuationLayers: Partial<Record<EvacuationKind, string>> = {}
    for (const kind of evacuationKinds) {
      const matched = matchName([evacuationDefaultTables[kind]], layerNames)
      if (matched) defaultEvacuationLayers[kind] = matched
    }
    const unionColumns = [...new Set(layers.flatMap((layer) => layer.columns))]
    return {
      layers,
      defaultEvacuationLayers,
      defaultColumns: resolveDefaultColumns(code, unionColumns, true),
    }
  }
  const defaultLayerName = gisDefaultLayerName(code)
  const defaultLayer = layers.length === 1 ? layers[0]?.name : defaultLayerName ? matchName([defaultLayerName], layerNames) : undefined
  const activeLayer = parsed.layers.find((layer) => layer.name === defaultLayer) ?? parsed.layers[0]
  return {
    layers,
    defaultLayer,
    defaultColumns: resolveDefaultColumns(code, activeLayer?.columns ?? [], false),
  }
}

function mapStandardFeatureProperties(code: GisDatasetCode, properties: Record<string, unknown>, columns: Record<string, string | null | undefined>) {
  if (isProgeoDataset(code)) {
    const mapped: Record<string, unknown> = {}
    for (const field of gisColumnMappings(code)) {
      mapped[field.key] = readColumnValue(properties, columns[field.key], field.label, field.required)
    }
    return progeoProperties[code].parse(mapped)
  }
  if (vulnerabilityDatasets.some((dataset) => dataset.code === code)) {
    const rawClass = readColumnValue(properties, columns.vulnerabilityClass, 'Kelas kerentanan', true)
    return {
      name: sourceName(properties, columns.name),
      vulnerabilityClass: parseNullableClass(rawClass),
    }
  }
  if (evacuationSupportingDatasets.some((dataset) => dataset.code === code)) {
    return { name: sourceName(properties, columns.name) }
  }
  switch (code) {
    case 'bahaya': {
      const rawClass = readColumnValue(properties, columns.hazardClass, 'Kelas bahaya', true)
      const parsed = parseNullableClass(rawClass)
      return { hazardClass: hazardClass.parse(parsed) }
    }
    case 'kapasitas': {
      const rawClass = readColumnValue(properties, columns.capacityClass, 'Kelas kapasitas', true)
      const rawScore = readColumnValue(properties, columns.capacityScore, 'Skor kapasitas', true)
      return capacityProperties.parse({
        name: sourceName(properties, columns.name),
        capacityClass: parseNullableClass(rawClass),
        capacityScore: parseNullableScore(rawScore),
      })
    }
    case 'keterpaparan': {
      const rawLandUse = readColumnValue(properties, columns.landUse, 'Penggunaan lahan', true)
      const rawPopulation = readColumnValue(properties, columns.estimatedPopulation, 'Estimasi penduduk', true)
      const landUse = parseNullableText(rawLandUse) ?? 'Tidak diketahui'
      const estimatedPopulation = parseNullableNonNegative(rawPopulation)
      return {
        landUse,
        estimatedPopulation: landUse === 'Pemukiman' ? estimatedPopulation : null,
      }
    }
    case 'area-longsor': {
      const rawLocation = readColumnValue(properties, columns.location, 'Lokasi', true)
      const rawArea = readColumnValue(properties, columns.areaM2, 'Luas (m²)', true)
      return {
        location: parseNullableText(rawLocation),
        areaM2: parseNullableNonNegative(rawArea),
      }
    }
    case 'area-terdampak':
    case 'persil-tanah': {
      const rawParcel = readColumnValue(properties, columns.parcelId, 'NIB / ID persil', true)
      const rawLandUse = readColumnValue(properties, columns.landUse, 'Penggunaan lahan', true)
      return {
        parcelId: parcelIdentity.parse(rawParcel ?? null),
        landUse: parseNullableText(rawLandUse) ?? 'Tidak diketahui',
      }
    }
    case 'jalur-evakuasi': {
      const rawKind = readColumnValue(properties, columns.kind, 'Jenis rute / titik', true)
      return {
        kind: z.enum(evacuationKinds).parse(rawKind),
        name: sourceName(properties, columns.name),
      }
    }
    default:
      throw new Error('Atribut dataset GIS tidak didukung.')
  }
}

export function buildGisCollection(parsed: ParsedGisFile, inputCode: string, selection?: GisConversionSelection): GisFeatureCollection {
  const code = gisCodeSchema.parse(inputCode)
  if (isGisTileDataset(code)) throw new Error('Dataset ubin peta memerlukan arsip .pmtiles.')
  const inspection = inspectParsedGis(parsed, code)
  const validate = (data: unknown) => gisDatasetUpdateSchema(code).parse({ filename: parsed.filename, data }).data

  if (code === 'jalur-evakuasi' && parsed.layers.length > 1) {
    const selectedLayers = { ...inspection.defaultEvacuationLayers, ...selection?.evacuationLayers }
    const unionColumns = [...new Set(parsed.layers.flatMap((layer) => layer.columns))]
    const columns = { ...resolveDefaultColumns(code, unionColumns, true), ...selection?.columns }
    const features: GisFeatureCollection['features'] = []
    for (const kind of evacuationKinds) {
      const layerName = selectedLayers[kind]
      if (!layerName) throw new Error(`Pilih layer sumber untuk ${kind}.`)
      const layer = parsed.layers.find((entry) => entry.name === layerName)
      if (!layer) throw new Error(`Layer sumber tidak ditemukan (${layerName}).`)
      for (const feature of layer.features) {
        const id = feature.id ?? features.length
        features.push({
          type: 'Feature',
          id: `${kind}-${id}`,
          geometry: feature.geometry,
          properties: { kind, name: sourceName(feature.properties, columns.name) },
        })
      }
    }
    return validate({ type: 'FeatureCollection', features })
  }

  const chosenLayerName = selection?.layer ?? inspection.defaultLayer
  if (!chosenLayerName) throw new Error('Pilih lapisan sumber dari berkas GIS.')
  const layer = parsed.layers.find((entry) => entry.name === chosenLayerName)
  if (!layer) throw new Error(`Lapisan sumber tidak ditemukan (${chosenLayerName}).`)
  const defaults = resolveDefaultColumns(code, layer.columns, false)
  const columns: Record<string, string | null | undefined> = { ...defaults }
  if (selection?.columns) {
    for (const [key, value] of Object.entries(selection.columns)) {
      if (value !== undefined) columns[key] = value
    }
  }
  const features = layer.features.map((feature) => ({
    type: 'Feature' as const,
    ...(feature.id === undefined ? {} : { id: feature.id }),
    geometry: feature.geometry,
    properties: mapStandardFeatureProperties(code, feature.properties, columns),
  }))
  return validate({ type: 'FeatureCollection', features })
}

export async function inspectGisBytes(bytes: ArrayBuffer, filename: string, inputCode: string, wasmUrl: string): Promise<GisInspection> {
  const parsed = await parseGisBytes(bytes, filename, wasmUrl)
  return inspectParsedGis(parsed, inputCode)
}

export async function convertGisBytes(bytes: ArrayBuffer, filename: string, inputCode: string, wasmUrl: string, selection?: GisConversionSelection): Promise<GisFeatureCollection> {
  const parsed = await parseGisBytes(bytes, filename, wasmUrl)
  return buildGisCollection(parsed, inputCode, selection)
}

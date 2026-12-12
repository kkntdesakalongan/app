import initSqlJs from 'sql.js'
import proj4 from 'proj4'
import shp from 'shpjs'
import { z } from 'zod/v4'
import {
  capacityProperties,
  evacuationKinds,
  evacuationSupportingDatasets,
  gisCodeSchema,
  gisDatasetUpdateSchema,
  gisGeometrySchema,
  isProgeoDataset,
  progeoProperties,
  vulnerabilityClasses,
  vulnerabilityDatasets,
  type GisFeatureCollection,
  type ProgeoCode,
} from '@kalongan/gis'

export type { GisFeatureCollection } from '@kalongan/gis'

const inputFeature = z.object({ type: z.literal('Feature'), id: z.union([z.number(), z.string()]).optional(), geometry: gisGeometrySchema, properties: z.record(z.string(), z.unknown()).nullable() })
const collection = z.object({ type: z.literal('FeatureCollection'), features: z.array(inputFeature).min(1).max(50000) })
type DatasetCode = z.infer<typeof gisCodeSchema>

const nullableText = z.string().nullable()
const nullableNumber = z.number().finite().nonnegative().nullable()
const parcelIdentity = z.union([z.string(), z.number().finite(), z.null()])
const hazardClass = z.enum(vulnerabilityClasses)

function sourceName(properties: Record<string, unknown>, field?: string) {
  const value = field ? properties[field] : null
  return typeof value === 'string' ? value.trim() || null : null
}

function canonicalProperties(code: DatasetCode, properties: Record<string, unknown>, canonicalOnly = false) {
  switch (code) {
    case 'kapasitas': {
      if (canonicalOnly || 'capacityClass' in properties) return capacityProperties.parse(properties)
      const source = z
        .object({
          'NAMA DUSUN': nullableText,
          KELAS_CAPA: z.union([z.int().min(1).max(3), z.nan().transform(() => null)]).nullable(),
          S_Capacity: z.union([z.number(), z.nan().transform(() => null)]).nullable(),
        })
        .parse(properties)
      return { name: sourceName(source, 'NAMA DUSUN'), capacityClass: source.KELAS_CAPA === null ? null : vulnerabilityClasses[source.KELAS_CAPA - 1], capacityScore: source.S_Capacity }
    }
    case 'bahaya': {
      if (canonicalOnly || 'hazardClass' in properties) return z.object({ hazardClass }).parse(properties)
      const source = z.object({ KELAS_3: hazardClass }).parse(properties)
      return { hazardClass: source.KELAS_3 }
    }
    case 'keterpaparan': {
      if (canonicalOnly || 'landUse' in properties) return z.object({ landUse: z.string(), estimatedPopulation: nullableNumber }).parse(properties)
      const source = z.object({ KELAS: nullableText, p: nullableNumber }).parse(properties)
      return { landUse: source.KELAS ?? 'Tidak diketahui', estimatedPopulation: source.KELAS === 'Pemukiman' ? source.p : null }
    }
    case 'area-longsor': {
      if (canonicalOnly || 'location' in properties) return z.object({ location: nullableText, areaM2: nullableNumber }).parse(properties)
      const source = z.object({ lokasi: nullableText, luas_m2: nullableNumber }).parse(properties)
      return { location: source.lokasi, areaM2: source.luas_m2 }
    }
    case 'jalur-evakuasi':
      throw new Error('Fitur evakuasi memerlukan jenis rute atau titik.')
    case 'area-terdampak':
    case 'persil-tanah': {
      if (canonicalOnly || 'parcelId' in properties) return z.object({ parcelId: parcelIdentity, landUse: z.string() }).parse(properties)
      const source = z.object({ NIB: parcelIdentity, PENGGUNAAN: nullableText }).parse(properties)
      return { parcelId: source.NIB, landUse: source.PENGGUNAAN ?? 'Tidak diketahui' }
    }
    default:
      throw new Error('Atribut dataset GIS tidak didukung.')
  }
}

const evacuationTables = {
  'longsor-tes': 'rute_titik longsor ke tes',
  'tes-tea': 'rute_tes ke_tea',
  tes: 'titik_evakuasi_sementara',
  tea: 'master poin TEA',
} satisfies Record<(typeof evacuationKinds)[number], string>

type Geometry = z.infer<typeof gisGeometrySchema>
type Position = [number, number]

const utm49South = proj4('EPSG:32749', 'EPSG:4326')
const utmPosition = z.tuple([z.number(), z.number()]).transform((point) => utm49South.forward(point))
const utmPolygon = z.array(z.array(utmPosition))
const utmGeometry = z.discriminatedUnion('type', [
  z.object({ type: z.literal('Point'), coordinates: utmPosition }),
  z.object({ type: z.literal('Polygon'), coordinates: utmPolygon }),
  z.object({ type: z.literal('MultiPolygon'), coordinates: z.array(utmPolygon) }),
])
const namedCrs = z.object({ type: z.literal('name'), properties: z.object({ name: z.string() }) })
const inheritedCrs = z.never({ error: 'Tentukan sistem koordinat pada koleksi GeoJSON.' }).optional()

function readProgeoCollection(data: unknown, code: ProgeoCode) {
  const { crs } = z.object({ crs: namedCrs.optional() }).parse(data)
  const name = crs?.properties.name
  const projected = name === 'EPSG:32749' || name === 'urn:ogc:def:crs:EPSG::32749'
  if (name !== undefined && !projected && !['EPSG:4326', 'urn:ogc:def:crs:EPSG::4326', 'urn:ogc:def:crs:OGC:1.3:CRS84'].includes(name)) {
    throw new Error('Sistem koordinat GeoJSON tidak didukung.')
  }
  const feature = inputFeature.extend({
    crs: inheritedCrs,
    geometry: z.looseObject({ crs: inheritedCrs }).pipe(projected ? utmGeometry : gisGeometrySchema),
    properties: progeoProperties[code],
  })
  return collection.extend({ features: z.array(feature).min(1).max(50000) }).parse(data)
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

export async function convertGisBytes(bytes: ArrayBuffer, filename: string, inputCode: string, wasmUrl: string): Promise<GisFeatureCollection> {
  const code = gisCodeSchema.parse(inputCode)
  const extension = filename.split('.').pop()?.toLowerCase()
  const vulnerability = vulnerabilityDatasets.find((dataset) => dataset.code === code)
  const supporting = evacuationSupportingDatasets.find((dataset) => dataset.code === code)
  const validate = (data: unknown) => gisDatasetUpdateSchema(code).parse({ filename, data }).data
  if (isProgeoDataset(code)) {
    if (extension !== 'geojson' && extension !== 'json') throw new Error('Gunakan berkas GeoJSON.')
    return validate(readProgeoCollection(JSON.parse(new TextDecoder().decode(bytes)), code))
  }
  let data: unknown
  if (extension === 'gpkg' && !vulnerability) {
    const SQL = await initSqlJs({ locateFile: () => wasmUrl })
    const db = new SQL.Database(new Uint8Array(bytes))
    try {
      const layers = db.exec('SELECT table_name, column_name, srs_id, z, m FROM gpkg_geometry_columns')[0]?.values ?? []
      if (code !== 'jalur-evakuasi' && !supporting && layers.length !== 1) throw new Error('GeoPackage harus memiliki satu layer poligon.')
      const sources = code === 'jalur-evakuasi' ? evacuationKinds.map((kind) => ({ kind, table: evacuationTables[kind] })) : [{ kind: null, table: supporting?.table ?? layers[0]?.[0] }]
      const quote = (name: string) => '"' + name.replaceAll('"', '""') + '"'
      const features: GisFeatureCollection['features'] = []
      for (const { kind, table: sourceTable } of sources) {
        const layer = layers.find(([table]) => table === sourceTable)
        if (!layer) throw new Error(`Layer GeoPackage tidak ditemukan${typeof sourceTable === 'string' ? ` (${sourceTable})` : ''}.`)
        const [table, column, srs, zDimension, mDimension] = layer
        if (typeof table !== 'string' || typeof column !== 'string' || zDimension !== 0 || mDimension !== 0) throw new Error('Layer harus memiliki geometri dua dimensi.')
        const definition = db.exec('SELECT definition FROM gpkg_spatial_ref_sys WHERE srs_id = ' + Number(srs))[0]?.values[0]?.[0]
        if (typeof definition !== 'string' || ![4326, 32749, 23835].includes(Number(srs))) throw new Error('Sistem koordinat sumber belum didukung.')
        const projection = proj4(definition, 'EPSG:4326')
        const statement = db.prepare('SELECT * FROM ' + quote(table))
        try {
          while (statement.step()) {
            const row = statement.getAsObject()
            const blob = row[column]
            if (!(blob instanceof Uint8Array)) throw new Error('Geometri kosong tidak didukung.')
            const id = typeof row.fid === 'number' ? row.fid : features.length
            features.push({
              type: 'Feature',
              id: kind ? `${kind}-${id}` : id,
              properties: kind
                ? { kind, name: sourceName(row, 'nama') }
                : supporting
                  ? { name: sourceName(row, 'nameField' in supporting ? supporting.nameField : undefined) }
                  : canonicalProperties(code, row),
              geometry: readGeometry(blob, (point) => projection.forward(point)),
            })
          }
        } finally {
          statement.free()
        }
      }
      data = { type: 'FeatureCollection', features }
    } finally {
      db.close()
    }
  } else if (extension === 'zip' && code !== 'jalur-evakuasi' && !supporting) {
    const result = await shp(bytes)
    if (vulnerability) {
      const matches = (Array.isArray(result) ? result : [result]).filter((layer) => layer.fileName?.split(/[/\\]/).at(-1)?.toUpperCase() === vulnerability.shapefile)
      if (matches.length !== 1) throw new Error(`ZIP harus memiliki satu shapefile ${vulnerability.shapefile}.`)
      const parsed = collection.parse(matches[0])
      return validate({
        ...parsed,
        features: parsed.features.map((feature) => {
          const properties = feature.properties ?? {}
          if (!(vulnerability.classField in properties)) throw new Error(`Kolom ${vulnerability.classField} tidak ditemukan.`)
          const raw = properties[vulnerability.classField]
          const value = typeof raw === 'string' ? raw.trim() : raw
          const classification = vulnerability.classField === 'SKOR' ? vulnerabilityClasses[Number(value) - 1] : String(value).toUpperCase()
          const name = sourceName(properties, 'nameField' in vulnerability ? vulnerability.nameField : undefined)
          return { ...feature, properties: { name, vulnerabilityClass: value === '' || value === null ? null : hazardClass.parse(classification) } }
        }),
      })
    }
    if (Array.isArray(result)) throw new Error('ZIP harus berisi satu shapefile beserta berkas pendampingnya.')
    data = result
  } else if (extension === 'geojson' || extension === 'json') {
    data = JSON.parse(new TextDecoder().decode(bytes))
  } else {
    throw new Error(
      vulnerability
        ? 'Gunakan ZIP shapefile atau GeoJSON.'
        : code === 'jalur-evakuasi' || supporting
          ? 'Gunakan GeoPackage Jalur Evakuasi atau GeoJSON.'
          : 'Gunakan GeoPackage, ZIP shapefile, atau GeoJSON.'
    )
  }
  if (code === 'jalur-evakuasi' || supporting || vulnerability) return validate(data)
  const parsed = collection.parse(data)
  return validate({
    type: 'FeatureCollection',
    features: parsed.features.map((feature) => ({ ...feature, properties: canonicalProperties(code, feature.properties ?? {}, extension === 'geojson' || extension === 'json') })),
  })
}

import { expect, it } from 'vitest'
import { gisTileMetadataSchema } from '@kalongan/gis'
import { buildGisCollection, convertGisBytes, inspectGisBytes, inspectParsedGis, type ParsedGisFile } from '../gisConversionCore'
import { cropFilter, evacuationFilter, gisLegend, gisStyle } from '../gisStyles'
import { cropCommodities } from '../progeoPopups'

const coordinates: [number, number][][] = [
  [
    [110, -7],
    [111, -7],
    [111, -8],
    [110, -7],
  ],
]
const geometry = {
  type: 'Polygon' as const,
  coordinates,
}

it('keeps missing capacity separate from low capacity and strips unrelated source fields', async () => {
  const features = [
    { name: 'Hutan', capacityClass: null, capacityScore: null, extra: 'private' },
    { name: 'A', capacityClass: 'RENDAH', capacityScore: 1 },
    { name: 'B', capacityClass: 'TINGGI', capacityScore: 2.5 },
  ].map((properties) => ({ type: 'Feature', geometry, properties }))
  const bytes = new TextEncoder().encode(JSON.stringify({ type: 'FeatureCollection', features }))
  const result = await convertGisBytes(bytes.buffer, 'kapasitas.geojson', 'kapasitas', '')
  expect(result.features[0]?.properties).toEqual({ name: 'Hutan', capacityClass: null, capacityScore: null })
  expect(result.features.map((feature) => gisStyle('kapasitas', feature).color)).toEqual(['#64748b', '#dc2626', '#16a34a'])
})

it('rejects hazard data or reversed severity colors in a risk archive', () => {
  const legend = [
    { label: 'Rendah', color: '#16a34a' },
    { label: 'Sedang', color: '#eab308' },
    { label: 'Tinggi', color: '#dc2626' },
    { label: 'Tidak tersedia', color: '#64748b' },
  ]
  const risk = { dataset_code: 'risiko-longsor', source_field: 'KELAS_RISK', source_features: 12, legend }
  expect(gisTileMetadataSchema.safeParse(risk).success).toBe(true)
  expect(gisTileMetadataSchema.safeParse({ ...risk, source_field: 'KELAS_BAHAYA' }).success).toBe(false)
  expect(gisTileMetadataSchema.safeParse({ ...risk, legend: legend.map((entry, index) => ({ ...entry, color: legend[2 - index]?.color ?? entry.color })) }).success).toBe(false)
})

it('separates fields and plantations while keeping their original land-use colors', () => {
  const features = ['Ladang', 'Sawah Irigasi', 'Sawah Tadah Hujan', 'Perkebunan', 'Hutan', 'Tidak diketahui'].map((landUse) => ({
    type: 'Feature' as const,
    geometry: { type: 'Polygon' as const, coordinates: geometry.coordinates },
    properties: { landUse },
  }))
  const fields = features.filter((feature) => cropFilter('pertanian')?.(feature))
  const plantations = features.filter((feature) => cropFilter('perkebunan')?.(feature))
  expect(fields.map((feature) => feature.properties.landUse)).toEqual(['Ladang', 'Sawah Irigasi', 'Sawah Tadah Hujan'])
  expect(plantations.map((feature) => feature.properties.landUse)).toEqual(['Perkebunan'])
  for (const [id, visible] of [
    ['pertanian', fields],
    ['perkebunan', plantations],
  ] as const) {
    expect(gisLegend(id)).toEqual(visible.map((feature) => ({ label: feature.properties.landUse, color: gisStyle('penggunaan-lahan', feature).color })))
    for (const feature of visible) expect(gisStyle(id, feature).color).toBe(gisStyle('penggunaan-lahan', feature).color)
  }
})

it('auto-detects recognized raw GIS columns in GeoJSON and allows overriding renamed columns', async () => {
  const rawBytes = new TextEncoder().encode(
    JSON.stringify({
      type: 'FeatureCollection',
      features: [{ type: 'Feature', geometry, properties: { KELAS_3: 'TINGGI', extra: 'ignore' } }],
    })
  )
  const inspected = await inspectGisBytes(rawBytes.buffer, 'bahaya.geojson', 'bahaya', '')
  expect(inspected.defaultColumns).toEqual({ hazardClass: 'KELAS_3' })
  const converted = await convertGisBytes(rawBytes.buffer, 'bahaya.geojson', 'bahaya', '')
  expect(converted.features[0]?.properties).toEqual({ hazardClass: 'TINGGI' })

  const renamedBytes = new TextEncoder().encode(
    JSON.stringify({
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', geometry, properties: { kelas_baru: 2 } },
        { type: 'Feature', geometry, properties: { kelas_baru: 'rendah' } },
      ],
    })
  )
  const renamedInspection = await inspectGisBytes(renamedBytes.buffer, 'bahaya-baru.geojson', 'bahaya', '')
  expect(renamedInspection.defaultColumns).toEqual({ hazardClass: null })
  const overridden = await convertGisBytes(renamedBytes.buffer, 'bahaya-baru.geojson', 'bahaya', '', {
    columns: { hazardClass: 'kelas_baru' },
  })
  expect(overridden.features.map((feature) => feature.properties)).toEqual([{ hazardClass: 'SEDANG' }, { hazardClass: 'RENDAH' }])
})

it('defaults to the recognized layer in multi-layer sources and supports layer and column overrides', () => {
  const parsed: ParsedGisFile = {
    filename: 'kerentanan.zip',
    layers: [
      {
        name: 'RUMAH',
        columns: ['KELAS'],
        features: [{ geometry: { type: 'Polygon', coordinates: geometry.coordinates }, properties: { KELAS: 'RENDAH' } }],
      },
      {
        name: 'KERENTANAN_FISIK',
        columns: ['KELAS', 'Keterangan'],
        features: [{ geometry: { type: 'Polygon', coordinates: geometry.coordinates }, properties: { KELAS: 'TINGGI', Keterangan: 'Zona A' } }],
      },
      {
        name: 'KERENTANAN_REVISI',
        columns: ['skor_baru', 'label_baru'],
        features: [{ geometry: { type: 'Polygon', coordinates: geometry.coordinates }, properties: { skor_baru: 2, label_baru: 'Zona B' } }],
      },
    ],
  }
  const inspected = inspectParsedGis(parsed, 'kerentanan-fisik')
  expect(inspected.defaultLayer).toBe('KERENTANAN_FISIK')
  expect(inspected.defaultColumns).toEqual({ vulnerabilityClass: 'KELAS', name: null })
  expect(buildGisCollection(parsed, 'kerentanan-fisik').features[0]?.properties).toEqual({
    vulnerabilityClass: 'TINGGI',
    name: null,
  })
  expect(
    buildGisCollection(parsed, 'kerentanan-fisik', {
      layer: 'KERENTANAN_REVISI',
      columns: { vulnerabilityClass: 'skor_baru', name: 'label_baru' },
    }).features[0]?.properties
  ).toEqual({
    vulnerabilityClass: 'SEDANG',
    name: 'Zona B',
  })
})

it('separates evacuation routes and points into independent map layers', () => {
  const features = [
    {
      kind: 'longsor-tes',
      geometry: {
        type: 'LineString' as const,
        coordinates: [
          [110, -7],
          [111, -7],
        ],
      },
    },
    {
      kind: 'tes-tea',
      geometry: {
        type: 'LineString' as const,
        coordinates: [
          [110, -7],
          [111, -7],
        ],
      },
    },
    { kind: 'tes', geometry: { type: 'Point' as const, coordinates: [110, -7] } },
    { kind: 'tea', geometry: { type: 'Point' as const, coordinates: [110, -7] } },
  ].map(({ kind, geometry: geom }) => ({ type: 'Feature' as const, geometry: geom, properties: { kind, name: null } }))

  for (const [layerId, expectedKind] of [
    ['rute-longsor-tes', 'longsor-tes'],
    ['rute-tes-tea', 'tes-tea'],
    ['titik-evakuasi-sementara', 'tes'],
    ['titik-evakuasi-akhir', 'tea'],
  ] as const) {
    const matched = features.filter((feature) => evacuationFilter(layerId)?.(feature))
    expect(matched.map((feature) => feature.properties.kind)).toEqual([expectedKind])
    expect(gisLegend(layerId)).toHaveLength(1)
  }
})

it('extracts positive crop commodities and excludes zero or dash values', () => {
  expect(
    cropCommodities({
      Id: '1',
      'NAMA DUSUN': 'KALONGAN',
      PADI: '64 ton',
      JAGUNG: '0 ton',
      SINGKONG: '-',
      KELAPA: '7.5 ton',
      KOPI: '0.4 ton',
      KAPUK: '0 ton',
      KAKAO: '0.35 ton',
    })
  ).toEqual([
    { name: 'padi', amount: '64 ton' },
    { name: 'kelapa', amount: '7.5 ton' },
    { name: 'kopi', amount: '0.4 ton' },
    { name: 'kakao', amount: '0.35 ton' },
  ])
})

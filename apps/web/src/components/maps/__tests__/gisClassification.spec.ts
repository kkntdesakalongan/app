import { expect, it } from 'vitest'
import { gisTileMetadataSchema } from '@kalongan/gis'
import { convertGisBytes } from '../gisConversionCore'
import { cropFilter, gisLegend, gisStyle } from '../gisStyles'

const geometry = {
  type: 'Polygon',
  coordinates: [
    [
      [110, -7],
      [111, -7],
      [111, -8],
      [110, -7],
    ],
  ],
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

import { expect, it } from 'vitest'
import { gisTileMetadataSchema } from '@kalongan/gis'
import { convertGisBytes } from '../gisConversionCore'
import { gisStyle } from '../gisStyles'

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

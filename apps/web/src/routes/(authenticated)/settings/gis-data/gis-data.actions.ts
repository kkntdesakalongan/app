import { gisFeatureCollectionSchema, isGisTileDataset } from '@kalongan/gis'
import { api } from '@/framework/api'

const update = api.mutate('PATCH', '/gis-data/update/{id}')

export async function uploadGisSource(id: string, source: File) {
  const params = { path: { id } }
  const filename = source.name
  if (isGisTileDataset(id)) {
    const { url, key } = await api.call('POST', '/gis-data/tile-upload/{id}', { params, body: { filename } })
    const uploaded = await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/octet-stream', 'If-None-Match': '*' },
      body: source,
    })
    if (!uploaded.ok) throw new Error('Arsip PMTiles tidak dapat diunggah.')
    return update({ params, body: { filename, tileKey: key } })
  }
  if (source.size < 4_000_000) {
    const data = gisFeatureCollectionSchema.parse(JSON.parse(await source.text()))
    return update({ params, body: { filename, data } })
  }
  const compressed = source.stream().pipeThrough(new CompressionStream('gzip'))
  const blob = await new Response(compressed).blob()
  const gzipBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => {
      const dataUrl = String(reader.result)
      resolve(dataUrl.slice(dataUrl.indexOf(',') + 1))
    }
    reader.readAsDataURL(blob)
  })
  return update({ params, body: { filename, gzipBase64 } })
}

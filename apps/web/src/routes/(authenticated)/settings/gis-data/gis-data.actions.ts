import { gisFeatureCollectionSchema, isGisTileDataset, type GisFeatureCollection } from '@kalongan/gis'
import { api, apiUrl } from '@/framework/api'

const update = api.mutate('PATCH', '/gis-data/update/{id}')

async function compressGzipBase64(text: string) {
  const compressed = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))
  const blob = await new Response(compressed).blob()
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => {
      const dataUrl = String(reader.result)
      resolve(dataUrl.slice(dataUrl.indexOf(',') + 1))
    }
    reader.readAsDataURL(blob)
  })
}

export async function uploadGisSource(id: string, source: File, converted?: GisFeatureCollection) {
  const params = { path: { id } }
  const filename = source.name
  const { url, key } = await api.call('POST', '/gis-data/source-upload/{id}', { params, body: { filename } })
  const uploaded = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/octet-stream', 'If-None-Match': '*' },
    body: source,
  })
  if (!uploaded.ok) throw new Error('Berkas sumber GIS tidak dapat diunggah.')

  if (isGisTileDataset(id)) {
    return update({ params, body: { filename, sourceKey: key } })
  }
  if (!converted) throw new Error('Data vektor hasil konversi tidak tersedia.')
  const data = gisFeatureCollectionSchema.parse(converted)
  const serialized = JSON.stringify(data)
  if (serialized.length < 4_000_000) {
    return update({ params, body: { filename, sourceKey: key, data } })
  }
  const gzipBase64 = await compressGzipBase64(serialized)
  return update({ params, body: { filename, sourceKey: key, gzipBase64 } })
}

function filenameFromDisposition(header: string | null, fallback: string) {
  if (!header) return fallback
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header)?.[1]
  if (encoded) {
    try {
      return decodeURIComponent(encoded)
    } catch {
      return fallback
    }
  }
  const quoted = /filename="([^"]+)"/i.exec(header)?.[1]
  return quoted || fallback
}

export async function downloadGisSource(id: string, fallbackFilename?: string | null) {
  const url = new URL(`gis-data/source/${encodeURIComponent(id)}`, apiUrl)
  const response = await fetch(url, { credentials: 'include' })
  if (!response.ok) throw new Error('Berkas sumber tidak dapat diunduh.')
  const blob = await response.blob()
  const filename = filenameFromDisposition(response.headers.get('Content-Disposition'), fallbackFilename || `${id}.bin`)
  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
}

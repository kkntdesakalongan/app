import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { eq } from 'drizzle-orm'
import { app } from '../../../app'
import { closeDb, getDb } from '../../../db'
import { createSystemSession } from '../../../testing/session'
import { gisData } from './gis-data.table'

const objects = new Map<string, Uint8Array>()

vi.mock('../../../storage/s3', () => ({
  headBucket: vi.fn(),
  listObjects: vi.fn(),
  createPresignedDownload: vi.fn(),
  createPresignedUpload: vi.fn(async ({ key }: { key: string }) => ({
    url: `https://storage.test/${encodeURIComponent(key)}`,
    expiresIn: 900,
  })),
  putObject: vi.fn(async (key: string, body: Uint8Array) => {
    objects.set(key, new Uint8Array(body))
  }),
  getObjectBytes: vi.fn(async (key: string) => {
    const bytes = objects.get(key)
    if (!bytes) throw Object.assign(new Error('Not found'), { $metadata: { httpStatusCode: 404 } })
    return new Uint8Array(bytes)
  }),
  getObjectRange: vi.fn(async (key: string, start: number, end: number) => {
    const bytes = objects.get(key)
    if (!bytes) throw Object.assign(new Error('Not found'), { $metadata: { httpStatusCode: 404 } })
    return { bytes: bytes.subarray(start, end + 1), size: bytes.byteLength, etag: null }
  }),
  getObjectSize: vi.fn(async (key: string) => {
    const bytes = objects.get(key)
    if (!bytes) throw Object.assign(new Error('Not found'), { $metadata: { httpStatusCode: 404 } })
    return bytes.byteLength
  }),
  copyObject: vi.fn(async (sourceKey: string, destinationKey: string) => {
    const bytes = objects.get(sourceKey)
    if (!bytes) throw Object.assign(new Error('Not found'), { $metadata: { httpStatusCode: 404 } })
    objects.set(destinationKey, new Uint8Array(bytes))
  }),
  deleteObject: vi.fn(async (key: string) => {
    objects.delete(key)
  }),
}))

const sampleCollection = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [110.4, -7.1],
            [110.5, -7.1],
            [110.5, -7.2],
            [110.4, -7.1],
          ],
        ],
      },
      properties: { hazardClass: 'TINGGI' },
    },
  ],
}

let previousRow: typeof gisData.$inferSelect | undefined

beforeAll(async () => {
  ;[previousRow] = await getDb().select().from(gisData).where(eq(gisData.code, 'bahaya'))
  if (!previousRow) {
    await getDb().insert(gisData).values({ code: 'bahaya' })
  }
})

beforeEach(() => {
  objects.clear()
})

afterAll(async () => {
  if (previousRow) {
    await getDb()
      .update(gisData)
      .set({
        assetKey: previousRow.assetKey,
        sourceKey: previousRow.sourceKey,
        filename: previousRow.filename,
        featureCount: previousRow.featureCount,
        updatedAt: previousRow.updatedAt,
      })
      .where(eq(gisData.code, 'bahaya'))
  }
  await closeDb()
})

function jsonRequest(path: string, method: string, body?: unknown, cookie = '') {
  const headers = new Headers({ 'Content-Type': 'application/json' })
  if (cookie) headers.set('Cookie', cookie)
  return app.request(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

it('enforces dataset format rules, keeps original source files downloadable, and publishes validated GeoJSON separately', async () => {
  const limited = await createSystemSession([], 'gis-limited')
  const viewer = await createSystemSession(['view-gis-data'], 'gis-viewer')
  const editor = await createSystemSession(['view-gis-data', 'update-gis-data'], 'gis-editor')

  expect((await jsonRequest('/gis-data/source-upload/bahaya', 'POST', { filename: 'bahaya.gpkg' })).status).toBe(401)
  expect((await jsonRequest('/gis-data/source-upload/bahaya', 'POST', { filename: 'bahaya.gpkg' }, limited.cookie)).status).toBe(403)
  expect((await jsonRequest('/gis-data/source-upload/bahaya', 'POST', { filename: 'bahaya.pmtiles' }, editor.cookie)).status).toBe(400)
  expect((await jsonRequest('/gis-data/source-upload/intersection', 'POST', { filename: 'intersection.geojson' }, editor.cookie)).status).toBe(400)

  const presign = await jsonRequest('/gis-data/source-upload/bahaya', 'POST', { filename: 'bahaya.gpkg' }, editor.cookie)
  expect(presign.status).toBe(200)
  const { key: stagingKey } = (await presign.json()).data as { url: string; key: string }
  const originalBytes = new TextEncoder().encode('SQLite format 3\0raw-gpkg-bytes')
  objects.set(stagingKey, originalBytes)

  const committed = await jsonRequest(
    '/gis-data/update/bahaya',
    'PATCH',
    { filename: 'bahaya.gpkg', sourceKey: stagingKey, data: sampleCollection },
    editor.cookie,
  )
  expect(committed.status).toBe(200)
  const record = (await committed.json()).data
  expect(record).toMatchObject({
    code: 'bahaya',
    kind: 'vector',
    filename: 'bahaya.gpkg',
    featureCount: 1,
    available: true,
    sourceAvailable: true,
  })
  expect(objects.has(stagingKey)).toBe(false)

  const [stored] = await getDb().select().from(gisData).where(eq(gisData.code, 'bahaya'))
  expect(stored?.sourceKey).toMatch(/^gis\/bahaya\/source\/[0-9a-f-]+\.gpkg$/)
  expect(stored?.assetKey).toMatch(/^gis\/bahaya\/published\/[0-9a-f-]+\.geojson$/)

  expect((await app.request('/gis-data/source/bahaya')).status).toBe(401)
  expect((await app.request('/gis-data/source/bahaya', { headers: { Cookie: limited.cookie } })).status).toBe(403)

  const download = await app.request('/gis-data/source/bahaya', { headers: { Cookie: viewer.cookie } })
  expect(download.status).toBe(200)
  expect(download.headers.get('Content-Disposition')).toContain('filename="bahaya.gpkg"')
  expect(download.headers.get('X-Content-Type-Options')).toBe('nosniff')
  expect(new Uint8Array(await download.arrayBuffer())).toEqual(originalBytes)

  const publicGeo = await app.request('/public/gis-data/bahaya')
  expect(publicGeo.status).toBe(200)
  expect(publicGeo.headers.get('Content-Type')).toContain('application/geo+json')
  expect(await publicGeo.json()).toEqual(sampleCollection)

  const presignSecond = await jsonRequest('/gis-data/source-upload/bahaya', 'POST', { filename: 'bahaya-v2.geojson' }, editor.cookie)
  const { key: secondStaging } = (await presignSecond.json()).data as { key: string }
  objects.set(secondStaging, new TextEncoder().encode(JSON.stringify(sampleCollection)))

  const failedReplace = await jsonRequest(
    '/gis-data/update/bahaya',
    'PATCH',
    { filename: 'bahaya-v2.geojson', sourceKey: secondStaging, data: { type: 'FeatureCollection', features: [] } },
    editor.cookie,
  )
  expect(failedReplace.status).toBe(400)
  const [afterFail] = await getDb().select().from(gisData).where(eq(gisData.code, 'bahaya'))
  expect(afterFail?.assetKey).toBe(stored?.assetKey)
  expect(afterFail?.sourceKey).toBe(stored?.sourceKey)

  const replaced = await jsonRequest(
    '/gis-data/update/bahaya',
    'PATCH',
    { filename: 'bahaya-v2.geojson', sourceKey: secondStaging, data: sampleCollection },
    editor.cookie,
  )
  expect(replaced.status).toBe(200)
  expect(objects.has(stored!.assetKey!)).toBe(false)
  expect(objects.has(stored!.sourceKey!)).toBe(false)
})

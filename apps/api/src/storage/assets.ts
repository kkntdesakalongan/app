import { apiBasePath } from '../base-path'
import { AsyncLocalStorage } from 'node:async_hooks'
import type { Context, MiddlewareHandler } from 'hono'
import { uploadKey, uploadKeyPattern, storedAssetSchema, type StoredAsset } from '../schema'

export type StoredAssetMetadata = {
  size?: number
  updatedAt?: string | Date
  metadata?: Record<string, unknown>
}

const requestUrlStorage = new AsyncLocalStorage<string>()

export function assetRequestContext(): MiddlewareHandler {
  return async (c: Context, next: () => Promise<void>) => {
    const url = new URL(c.req.url)
    if (c.req.header('x-forwarded-proto') === 'https') url.protocol = 'https:'
    await requestUrlStorage.run(url.href, next)
  }
}

export function runWithAssetRequestUrl<T>(url: string, callback: () => T | Promise<T>) {
  return requestUrlStorage.run(url, callback)
}

function currentRequestUrl() {
  const url = requestUrlStorage.getStore()
  if (!url) throw new Error('Stored asset projection requires an active request URL.')
  return url
}

export function storedAsset(key: string, metadata: StoredAssetMetadata = {}): StoredAsset {
  const id = uploadKey.parse(key)
  const name = id.split('/').pop() || id
  const extension = name.split('.').pop()?.toLowerCase()
  const mimeType = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    pdf: 'application/pdf',
    txt: 'text/plain',
  }[extension ?? '']
  const url = new URL(`${apiBasePath}/files/object`, currentRequestUrl())
  url.searchParams.set('key', id)
  return storedAssetSchema.parse({
    kind: 'file',
    id,
    url: url.toString(),
    name,
    ...(mimeType ? { mimeType } : {}),
    ...(metadata.size === undefined ? {} : { size: metadata.size }),
    ...(metadata.updatedAt === undefined ? {} : { updatedAt: metadata.updatedAt instanceof Date ? metadata.updatedAt.toISOString() : metadata.updatedAt }),
    ...(metadata.metadata === undefined ? {} : { metadata: metadata.metadata }),
  })
}

export function projectImage<T extends { image: string | null }>(record: T) {
  const { image } = record
  return { ...record, image: image !== null && uploadKeyPattern.test(image.trim()) ? storedAsset(image) : image }
}

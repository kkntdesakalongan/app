import { subtle } from 'node:crypto'

const PRESIGNED_URL_EXPIRES_IN = 15 * 60
const DEFAULT_S3_TIMEOUT_MS = 15_000
const TRANSFER_S3_TIMEOUT_MS = 120_000
const ALGORITHM = 'AWS4-HMAC-SHA256'
const SCOPE = 'us-east-1/s3/aws4_request'
const UNSIGNED_PAYLOAD = 'UNSIGNED-PAYLOAD'
const encoder = new TextEncoder()
const hmac = { name: 'HMAC', hash: 'SHA-256' }

interface Storage {
  endpoint: URL
  bucket: string
  accessKey: string
  secretKey: string
  signingKey?: { date: string; key: ReturnType<typeof deriveSigningKey> }
}

interface PresignedUploadInput {
  key: string
  contentType: string
  createOnly?: boolean
}

interface ListedObject {
  Key?: string
  LastModified?: Date
  ETag?: string
  Size?: number
  StorageClass?: string
}

interface ListObjectsResult {
  Contents?: ListedObject[]
  CommonPrefixes?: { Prefix?: string }[]
  Name?: string
  Prefix?: string
  Delimiter?: string
  MaxKeys?: number
  KeyCount?: number
  StartAfter?: string
  ContinuationToken?: string
  NextContinuationToken?: string
  IsTruncated?: boolean
  $metadata: { httpStatusCode?: number; requestId?: string; extendedRequestId?: string }
}

let storage: Storage | undefined

function requiredEnv(name: 'S3_ENDPOINT' | 'S3_BUCKET' | 'S3_ACCESS_KEY' | 'S3_SECRET_KEY') {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`${name} is required.`)
  return value
}

function getStorage(): Storage {
  if (storage) return storage
  const endpoint = new URL(requiredEnv('S3_ENDPOINT'))
  if (!['http:', 'https:'].includes(endpoint.protocol)) throw new Error('S3_ENDPOINT must use http or https.')
  storage = {
    endpoint,
    bucket: requiredEnv('S3_BUCKET'),
    accessKey: requiredEnv('S3_ACCESS_KEY'),
    secretKey: requiredEnv('S3_SECRET_KEY'),
  }
  return storage
}

function encode(value: string) {
  return encodeURIComponent(value).replace(/[!'()*]/g, (char) => '%' + char.charCodeAt(0).toString(16).toUpperCase())
}

function canonicalQuery(query: URLSearchParams) {
  const ordered = new Map<string, string[]>()
  for (const [key, value] of query) {
    const name = encode(key)
    const values = ordered.get(name) ?? []
    values.push(encode(value))
    ordered.set(name, values)
  }
  return [...ordered.keys()].sort().flatMap((key) =>
    ordered.get(key)!.sort().map((value) => `${key}=${value}`),
  ).join('&')
}

async function sha256(value: BufferSource) {
  return Buffer.from(await subtle.digest('SHA-256', value)).toString('hex')
}

async function importSigningKey(key: BufferSource) {
  return subtle.importKey('raw', key, hmac, false, ['sign'])
}

async function deriveSigningKey(secret: string, date: string) {
  let key = await importSigningKey(encoder.encode(`AWS4${secret}`))
  for (const part of [date, ...SCOPE.split('/')]) {
    key = await importSigningKey(await subtle.sign('HMAC', key, encoder.encode(part)))
  }
  return key
}

async function signRequest(
  method: 'GET' | 'PUT' | 'DELETE' | 'HEAD',
  options: { key?: string; query?: Record<string, string>; contentType?: string; body?: Uint8Array<ArrayBuffer>; presign?: boolean; headers?: Record<string, string> },
  config = getStorage(),
) {
  const { key, query = {}, contentType, body, presign = false } = options
  const { endpoint, bucket, accessKey, secretKey } = config
  const segments = key?.split('/') ?? []
  if (segments.some((segment) => segment === '.' || segment === '..')) throw new Error('S3 object key contains a relative path segment.')
  const basePath = endpoint.pathname.replace(/\/$/, '').split('/').map((part) => encode(decodeURIComponent(part))).join('/')
  const path = `${basePath}/${[bucket, ...segments].map(encode).join('/')}`
  const timestamp = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '')
  const date = timestamp.slice(0, 8)
  const scope = `${date}/${SCOPE}`
  const credential = `${accessKey}/${scope}`
  const payloadHash = presign ? UNSIGNED_PAYLOAD : await sha256(body ?? encoder.encode(''))
  const headers = new Headers({ host: endpoint.host, ...options.headers })
  if (contentType !== undefined) headers.set('content-type', contentType)
  if (!presign) {
    headers.set('x-amz-content-sha256', payloadHash)
    headers.set('x-amz-date', timestamp)
  }
  const headerNames = [...headers.keys()].join(';')
  const canonicalHeaders = [...headers].map(([name, value]) => `${name}:${value.replace(/\s+/g, ' ')}\n`).join('')
  const params = new URLSearchParams(endpoint.searchParams)
  for (const [name, value] of Object.entries(query)) params.set(name, value)
  if (presign) {
    const signingParams = {
      'X-Amz-Algorithm': ALGORITHM,
      'X-Amz-Credential': credential,
      'X-Amz-Date': timestamp,
      'X-Amz-Expires': String(PRESIGNED_URL_EXPIRES_IN),
      'X-Amz-SignedHeaders': headerNames,
    }
    for (const [name, value] of Object.entries(signingParams)) params.set(name, value)
  }
  const search = canonicalQuery(params)
  const canonicalRequest = [method, path, search, canonicalHeaders, headerNames, payloadHash].join('\n')
  const stringToSign = [ALGORITHM, timestamp, scope, await sha256(encoder.encode(canonicalRequest))].join('\n')
  if (config.signingKey?.date !== date) config.signingKey = { date, key: deriveSigningKey(secretKey, date) }
  const signature = Buffer.from(await subtle.sign('HMAC', await config.signingKey.key, encoder.encode(stringToSign))).toString('hex')
  const url = endpoint.origin + path
  if (presign) return { url: `${url}?${search}&X-Amz-Signature=${signature}`, headers }
  headers.set('authorization', `${ALGORITHM} Credential=${credential}, SignedHeaders=${headerNames}, Signature=${signature}`)
  return { url: search ? `${url}?${search}` : url, headers }
}

async function request(
  method: Parameters<typeof signRequest>[0],
  options: Parameters<typeof signRequest>[1],
  config?: Storage,
  signal = AbortSignal.timeout(DEFAULT_S3_TIMEOUT_MS),
) {
  const { url, headers } = await signRequest(method, options, config)
  const response = await fetch(url, { method, headers, body: options.body, redirect: 'error', signal })
  if (!response.ok) {
    await response.body?.cancel()
    throw Object.assign(new Error(`S3 ${method} failed with HTTP ${response.status}.`), {
      $metadata: { httpStatusCode: response.status },
    })
  }
  return response
}

export async function headBucket(config: Storage, signal: AbortSignal): Promise<void> {
  await request('HEAD', {}, config, signal)
}

const xmlEntities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

function xmlField(xml: string, name: string) {
  if (new RegExp(`<${name}\\s*/>`).test(xml)) return ''
  return new RegExp(`<${name}>([^<]*)</${name}>`).exec(xml)?.[1]?.replace(
    /&(amp|lt|gt|quot|apos|#x[\da-fA-F]+|#\d+);/g,
    (_, entity: string) => xmlEntities[entity] ?? String.fromCodePoint(entity.startsWith('#x')
      ? Number.parseInt(entity.slice(2), 16)
      : Number(entity.slice(1))),
  )
}

function xmlNumber(xml: string, name: string) {
  const value = xmlField(xml, name)
  if (value === undefined) return
  const number = Number(value)
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(number)) throw new Error(`Invalid S3 ${name}.`)
  return number
}

function parseListObjects(xml: string): Omit<ListObjectsResult, '$metadata'> {
  const result = /^\s*(?:<\?xml[^?]*\?>\s*)?<ListBucketResult(?:\s[^>]*)?>([\s\S]*)<\/ListBucketResult>\s*$/.exec(xml)?.[1]
  if (result === undefined) throw new Error('Invalid S3 ListObjectsV2 response.')
  const contents = [...result.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)].map(([, item = '']) => {
    const modified = xmlField(item, 'LastModified')
    const lastModified = modified === undefined ? undefined : new Date(modified)
    if (lastModified && !Number.isFinite(lastModified.getTime())) throw new Error('Invalid S3 LastModified.')
    return {
      Key: xmlField(item, 'Key'),
      LastModified: lastModified,
      ETag: xmlField(item, 'ETag'),
      Size: xmlNumber(item, 'Size'),
      StorageClass: xmlField(item, 'StorageClass'),
    }
  })
  const commonPrefixes = [...result.matchAll(/<CommonPrefixes>([\s\S]*?)<\/CommonPrefixes>/g)]
    .map(([, item = '']) => ({ Prefix: xmlField(item, 'Prefix') }))
  const fields = result.replace(/<(Contents|CommonPrefixes)>[\s\S]*?<\/\1>/g, '')
  const truncated = xmlField(fields, 'IsTruncated')
  return {
    Contents: contents.length ? contents : undefined,
    CommonPrefixes: commonPrefixes.length ? commonPrefixes : undefined,
    Name: xmlField(fields, 'Name'),
    Prefix: xmlField(fields, 'Prefix'),
    Delimiter: xmlField(fields, 'Delimiter'),
    MaxKeys: xmlNumber(fields, 'MaxKeys'),
    KeyCount: xmlNumber(fields, 'KeyCount'),
    StartAfter: xmlField(fields, 'StartAfter'),
    ContinuationToken: xmlField(fields, 'ContinuationToken'),
    NextContinuationToken: xmlField(fields, 'NextContinuationToken'),
    IsTruncated: truncated === undefined ? undefined : truncated === 'true',
  }
}

export async function createPresignedUpload({ key, contentType, createOnly }: PresignedUploadInput) {
  const { url } = await signRequest('PUT', { key, contentType, presign: true, headers: createOnly ? { 'if-none-match': '*' } : undefined })
  return { url, expiresIn: PRESIGNED_URL_EXPIRES_IN }
}

export async function createPresignedDownload(key: string) {
  const { url } = await signRequest('GET', { key, presign: true })
  return { url, expiresIn: PRESIGNED_URL_EXPIRES_IN }
}

export async function putObject(key: string, body: Uint8Array, contentType: string): Promise<void> {
  const bytes = body.buffer instanceof ArrayBuffer
    ? new Uint8Array(body.buffer, body.byteOffset, body.byteLength)
    : Uint8Array.from(body)
  const response = await request('PUT', { key, body: bytes, contentType }, undefined, AbortSignal.timeout(TRANSFER_S3_TIMEOUT_MS))
  await response.body?.cancel()
}

export async function getObjectBytes(key: string): Promise<Uint8Array> {
  const response = await request('GET', { key })
  if (!response.body) throw new Error('Stored object has no body.')
  return new Uint8Array(await response.arrayBuffer())
}

export async function getObjectRange(key: string, start: number, end: number) {
  const response = await request('GET', { key, headers: { range: `bytes=${start}-${end}` } })
  const range = response.headers.get('content-range')?.match(/^bytes (\d+)-(\d+)\/(\d+)$/)
  const size = Number(range?.[3])
  const last = Math.min(end, size - 1)
  if (response.status !== 206 || !range || Number(range[1]) !== start || Number(range[2]) !== last ||
    Number(response.headers.get('content-length')) !== last - start + 1) {
    await response.body?.cancel()
    throw new Error('Storage returned an invalid byte range.')
  }
  return { bytes: new Uint8Array(await response.arrayBuffer()), size, etag: response.headers.get('etag') }
}

export async function getObjectSize(key: string) {
  const response = await request('HEAD', { key })
  const length = response.headers.get('content-length')
  return length === null ? undefined : Number(length)
}

export async function copyObject(sourceKey: string, destinationKey: string) {
  const source = [getStorage().bucket, ...sourceKey.split('/')].map(encode).join('/')
  const response = await request('PUT', { key: destinationKey, headers: { 'x-amz-copy-source': source } }, undefined, AbortSignal.timeout(TRANSFER_S3_TIMEOUT_MS))
  const result = await response.text()
  if (!/<CopyObjectResult[\s>]/.test(result) || !xmlField(result, 'ETag')) throw new Error('S3 failed to copy the object.')
}

export async function listObjects(prefix: string, continuationToken?: string): Promise<ListObjectsResult> {
  const query = { 'list-type': '2', prefix, delimiter: '/', ...(continuationToken ? { 'continuation-token': continuationToken } : {}) }
  const response = await request('GET', { query })
  return {
    ...parseListObjects(await response.text()),
    $metadata: {
      httpStatusCode: response.status,
      requestId: response.headers.get('x-amz-request-id') ?? undefined,
      extendedRequestId: response.headers.get('x-amz-id-2') ?? undefined,
    },
  }
}

export async function deleteObject(key: string) {
  const response = await request('DELETE', { key })
  await response.body?.cancel()
}

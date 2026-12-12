import type { UploadContext, UploadProgress } from '@southneuhof/loom'
import { api } from '../api'

const signedUploadSchema = api.recordSchema('/files/presigned-url', 'POST')
export const storedAssetSchema = signedUploadSchema.shape.asset
export type StoredAsset = ReturnType<typeof storedAssetSchema.parse>
type SignedUpload = ReturnType<typeof signedUploadSchema.parse>
const loadFiles = api.collection('/files')

async function presign(file: File, signal?: AbortSignal): Promise<SignedUpload> {
  return signedUploadSchema.parse(
    await api.call('POST', '/files/presigned-url', {
      body: {
        filename: file.name,
        contentType: file.type || 'application/octet-stream',
        size: file.size,
      },
      signal,
    })
  )
}

function uploadWithFetch(file: File, signed: SignedUpload, signal?: AbortSignal) {
  return fetch(signed.uploadUrl, {
    method: signed.method,
    headers: signed.headers,
    body: file,
    signal,
  })
    .then((response) => {
      if (!response.ok) throw new Error(`Direct file upload failed (status ${response.status}).`)
    })
    .catch((error) => {
      if (error instanceof Error && (error.message.startsWith('Direct file upload failed') || error.name === 'AbortError')) throw error
      throw new Error('Direct file upload failed due to a network error.')
    })
}

function uploadWithProgress(file: File, signed: SignedUpload, signal: AbortSignal | undefined, onProgress: (progress: UploadProgress) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    let settled = false
    const cleanup = () => signal?.removeEventListener('abort', abort)
    const fail = (error: Error) => {
      if (settled) return
      settled = true
      cleanup()
      reject(error)
    }
    const succeed = () => {
      if (settled) return
      settled = true
      cleanup()
      onProgress({ loaded: file.size, total: file.size })
      resolve()
    }
    const abort = () => xhr.abort()

    if (signal?.aborted) {
      fail(new Error('Direct file upload was aborted.'))
      return
    }
    signal?.addEventListener('abort', abort, { once: true })
    xhr.upload.addEventListener('progress', (event) => {
      const total = event.lengthComputable && event.total > 0 ? event.total : file.size
      onProgress({ loaded: Math.min(event.loaded, total), total })
    })
    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) succeed()
      else fail(new Error(`Direct file upload failed (status ${xhr.status}).`))
    })
    xhr.addEventListener('error', () => fail(new Error('Direct file upload failed due to a network error.')))
    xhr.addEventListener('abort', () => fail(new Error('Direct file upload was aborted.')))
    xhr.addEventListener('timeout', () => fail(new Error('Direct file upload timed out.')))

    try {
      xhr.open(signed.method, signed.uploadUrl)
      for (const [name, value] of Object.entries(signed.headers)) xhr.setRequestHeader(name, value)
      xhr.send(file)
    } catch {
      fail(new Error('Direct file upload could not be started.'))
    }
  })
}

export async function uploadFile(file: File, context: UploadContext = {}): Promise<StoredAsset> {
  const signed = await presign(file, context.signal)
  if (context.onProgress) await uploadWithProgress(file, signed, context.signal, context.onProgress)
  else await uploadWithFetch(file, signed, context.signal)
  return signed.asset
}

export async function listFiles(prefix: string, signal?: AbortSignal) {
  return (await loadFiles({ query: {}, searchParameters: { prefix }, signal })).data
}

export async function deleteFile(key: string, signal?: AbortSignal) {
  await api.call('DELETE', '/files/object', { body: { key }, signal })
}

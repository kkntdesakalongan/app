import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { listFiles, uploadFile } from '../storage'

const originalXMLHttpRequest = globalThis.XMLHttpRequest
const fetchMock = vi.fn<typeof fetch>()

describe('web S3 storage adapter', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    globalThis.XMLHttpRequest = originalXMLHttpRequest
  })

  it('requests a signed URL, sends signed headers directly, and returns the API asset', async () => {
    const file = new File(['x'], 'report.txt', { type: 'text/plain' })
    const signal = new AbortController().signal
    fetchMock.mockResolvedValueOnce(
      Response.json({
        data: {
          uploadUrl: 'https://minio.test/upload',
          asset: {
            kind: 'file',
            id: 'uploads/report.txt',
            url: 'https://api.test/files/object?key=uploads%2Freport.txt',
            name: 'report.txt',
            mimeType: 'text/plain',
            size: 1,
          },
          method: 'PUT',
          expiresIn: 300,
          headers: { 'Content-Type': 'text/plain' },
        },
      })
    )
    fetchMock.mockResolvedValueOnce(new Response(null))

    await expect(uploadFile(file, { signal })).resolves.toEqual({
      kind: 'file',
      id: 'uploads/report.txt',
      url: 'https://api.test/files/object?key=uploads%2Freport.txt',
      name: 'report.txt',
      mimeType: 'text/plain',
      size: 1,
    })
    expect(fetchMock).toHaveBeenCalledWith('https://minio.test/upload', {
      method: 'PUT',
      headers: { 'Content-Type': 'text/plain' },
      body: file,
      signal,
    })
  })

  it('uses XHR for progress and sends the signed header', async () => {
    const file = new File(['x'], 'report.txt', { type: 'text/plain' })
    fetchMock.mockResolvedValueOnce(
      Response.json({
        data: {
          uploadUrl: 'https://minio.test/upload',
          asset: {
            kind: 'file',
            id: 'uploads/report.txt',
            url: 'https://api.test/files/object?key=uploads%2Freport.txt',
            name: 'report.txt',
            mimeType: 'text/plain',
            size: 1,
          },
          method: 'PUT',
          expiresIn: 300,
          headers: { 'Content-Type': 'text/plain' },
        },
      })
    )
    let xhr!: FakeXMLHttpRequest
    class TestXMLHttpRequest extends FakeXMLHttpRequest {
      constructor() {
        super()
        xhr = this
      }
    }
    globalThis.XMLHttpRequest = TestXMLHttpRequest as unknown as typeof XMLHttpRequest
    const progress = vi.fn()
    const pending = uploadFile(file, { onProgress: progress })

    await vi.waitFor(() => expect(xhr).toBeDefined())
    xhr.triggerProgress(1, 1)
    xhr.status = 200
    xhr.trigger('load')
    await pending

    expect(xhr.open).toHaveBeenCalledWith('PUT', 'https://minio.test/upload')
    expect(xhr.setRequestHeader).toHaveBeenCalledWith('Content-Type', 'text/plain')
    expect(progress).toHaveBeenLastCalledWith({ loaded: file.size, total: file.size })
  })

  it('accepts a root folder with no parent in the wire response', async () => {
    const signal = new AbortController().signal
    const asset = {
      kind: 'file' as const,
      id: 'uploads/report.txt',
      url: 'https://api.test/files/object?key=uploads%2Freport.txt',
      name: 'report.txt',
    }
    const folder = { kind: 'folder', id: 'uploads/docs/', name: 'docs', parentId: null }
    fetchMock.mockResolvedValueOnce(Response.json({ data: [folder, asset], meta: { page: 1, pageSize: 10, total: 2 } }))

    await expect(listFiles('uploads/', signal)).resolves.toEqual([folder, asset])
  })
})

class FakeXMLHttpRequest {
  upload = {
    addEventListener: vi.fn((type: string, listener: (event: ProgressEvent) => void) => {
      this.uploadListeners.set(type, listener)
    }),
  }
  status = 0
  body: BodyInit | null = null
  private listeners = new Map<string, (event: Event) => void>()
  private uploadListeners = new Map<string, (event: ProgressEvent) => void>()

  open = vi.fn()
  setRequestHeader = vi.fn()
  addEventListener(type: string, listener: (event: Event) => void) {
    this.listeners.set(type, listener)
  }
  send(body: BodyInit | null) {
    this.body = body
  }
  abort() {
    this.trigger('abort')
  }
  trigger(type: string) {
    this.listeners.get(type)?.(new Event(type))
  }
  triggerProgress(loaded: number, total: number) {
    this.uploadListeners.get('progress')?.({ loaded, total, lengthComputable: true } as ProgressEvent)
  }
}

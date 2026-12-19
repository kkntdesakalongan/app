import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url'
import type { GisConversionSelection, GisFeatureCollection, GisInspection } from './gisConversionCore'

export type { GisConversionSelection, GisFeatureCollection, GisInspection } from './gisConversionCore'

export interface GisFileSession {
  inspection: GisInspection
  build: (selection?: GisConversionSelection, signal?: AbortSignal) => Promise<GisFeatureCollection>
  close: () => void
}

type WorkerResponse = {
  id: number
  inspection?: GisInspection
  data?: GisFeatureCollection
  error?: string
}

export async function openGisFileSession(file: File, code: string, signal?: AbortSignal): Promise<GisFileSession> {
  if (file.size > 25 * 1024 * 1024) throw new Error('Ukuran berkas maksimal 25 MiB.')
  if (signal?.aborted) throw new DOMException('Konversi dibatalkan.', 'AbortError')
  const bytes = await file.arrayBuffer()
  if (signal?.aborted) throw new DOMException('Konversi dibatalkan.', 'AbortError')

  const worker = new Worker(new URL('./gisConversion.worker.ts', import.meta.url), { type: 'module' })
  let nextId = 1
  const pending = new Map<number, { resolve: (value: WorkerResponse) => void; reject: (error: Error) => void }>()

  worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
    const entry = pending.get(event.data.id)
    if (!entry) return
    pending.delete(event.data.id)
    if (event.data.error) entry.reject(new Error(event.data.error))
    else entry.resolve(event.data)
  }

  worker.onerror = () => {
    for (const entry of pending.values()) entry.reject(new Error('Konversi data GIS gagal.'))
    pending.clear()
    worker.terminate()
  }

  function close() {
    for (const entry of pending.values()) entry.reject(new DOMException('Konversi dibatalkan.', 'AbortError'))
    pending.clear()
    worker.terminate()
  }

  function send(payload: Record<string, unknown>, transfer: Transferable[], requestSignal?: AbortSignal) {
    const id = nextId++
    return new Promise<WorkerResponse>((resolve, reject) => {
      const abort = () => {
        pending.delete(id)
        reject(new DOMException('Konversi dibatalkan.', 'AbortError'))
      }
      if (requestSignal?.aborted) return abort()
      requestSignal?.addEventListener('abort', abort, { once: true })
      pending.set(id, {
        resolve: (value) => {
          requestSignal?.removeEventListener('abort', abort)
          resolve(value)
        },
        reject: (error) => {
          requestSignal?.removeEventListener('abort', abort)
          reject(error)
        },
      })
      worker.postMessage({ ...payload, id }, transfer)
    })
  }

  let response: WorkerResponse
  try {
    response = await send({ action: 'open', bytes, filename: file.name, code, wasmUrl: new URL(wasmUrl, window.location.href).href }, [bytes], signal)
  } catch (error) {
    close()
    throw error
  }
  if (!response.inspection) {
    close()
    throw new Error('Struktur berkas GIS tidak tersedia.')
  }

  return {
    inspection: response.inspection,
    async build(selection, buildSignal) {
      const result = await send({ action: 'build', selection }, [], buildSignal)
      if (!result.data) throw new Error('Hasil konversi tidak tersedia.')
      return result.data
    },
    close,
  }
}

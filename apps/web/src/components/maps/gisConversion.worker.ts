import { buildGisCollection, inspectParsedGis, parseGisBytes, type GisConversionSelection, type ParsedGisFile } from './gisConversionCore'

let cached: { parsed: ParsedGisFile; code: string } | undefined

type WorkerRequest = { id: number; action: 'open'; bytes: ArrayBuffer; filename: string; code: string; wasmUrl: string } | { id: number; action: 'build'; selection?: GisConversionSelection }

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const request = event.data
  try {
    if (request.action === 'open') {
      const parsed = await parseGisBytes(request.bytes, request.filename, request.wasmUrl)
      cached = { parsed, code: request.code }
      self.postMessage({ id: request.id, inspection: inspectParsedGis(parsed, request.code) })
      return
    }
    if (!cached) throw new Error('Berkas sumber belum dimuat.')
    self.postMessage({ id: request.id, data: buildGisCollection(cached.parsed, cached.code, request.selection) })
  } catch (error) {
    self.postMessage({ id: request.id, error: error instanceof Error ? error.message : 'Konversi data GIS gagal.' })
  }
}

import { GridLayer, latLngBounds, type Coords, type DoneCallback, type GridLayerOptions, type TileEvent } from 'leaflet'
import { TileType, type PMTiles } from 'pmtiles'
import type { FeatureCollection } from 'geojson'
import { gisTileMetadataSchema } from '@southneuhof/api/src/routes/(authenticated)/gis-data/schema.ts'

export async function readGisTileArchive(source: PMTiles, code: string) {
  const [header, payload] = await Promise.all([source.getHeader(), source.getMetadata()])
  const metadata = gisTileMetadataSchema.parse(payload)
  if (header.tileType !== TileType.Png || metadata.dataset_code !== code) throw new Error('Arsip PMTiles tidak sesuai dengan dataset ini.')
  const bounds = latLngBounds([header.minLat, header.minLon], [header.maxLat, header.maxLon])
  return { source, header, metadata, bounds }
}

type GisTileArchive = Awaited<ReturnType<typeof readGisTileArchive>>
export type GisOverlay = { kind: 'geojson'; data: FeatureCollection } | { kind: 'tiles'; data: GisTileArchive }

export class GisRasterTiles extends GridLayer {
  private readonly requests = new WeakMap<HTMLElement, AbortController>()
  private readonly source: PMTiles

  constructor(archive: GisTileArchive, options: GridLayerOptions = {}) {
    super({ ...options, noWrap: true, bounds: archive.bounds, minZoom: archive.header.minZoom, maxNativeZoom: archive.header.maxZoom })
    this.source = archive.source
    this.on('tileunload', (event: TileEvent) => this.requests.get(event.tile)?.abort())
  }

  protected override createTile(coords: Coords, done: DoneCallback) {
    const tile = document.createElement('canvas')
    const size = this.getTileSize()
    tile.width = size.x
    tile.height = size.y
    const controller = new AbortController()
    this.requests.set(tile, controller)

    this.source
      .getZxy(coords.z, coords.x, coords.y, controller.signal)
      .then(async (result) => {
        if (result && !controller.signal.aborted) {
          const image = await createImageBitmap(new Blob([result.data], { type: 'image/png' }))
          if (!controller.signal.aborted) tile.getContext('2d')?.drawImage(image, 0, 0, size.x, size.y)
          image.close()
        }
        if (!controller.signal.aborted) done(undefined, tile)
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) done(error instanceof Error ? error : new Error('Ubin GIS tidak dapat dimuat.'), tile)
      })
      .finally(() => this.requests.delete(tile))
    return tile
  }
}

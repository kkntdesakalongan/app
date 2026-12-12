import type { FileManagerPluginOptions, ManagedAsset } from '@southneuhof/loom/file-manager'
import { deleteFile, listFiles, storedAssetSchema, uploadFile } from './storage'

function toManagedAsset(asset: Awaited<ReturnType<typeof listFiles>>[number], parentId: string | null = null): ManagedAsset {
  return asset.kind === 'folder' ? asset : { ...asset, parentId, previewUrl: asset.url }
}

export const fileManagerOptions: FileManagerPluginOptions = {
  root: 'uploads/',
  operations: {
    async list({ parentId, signal }) {
      const data = (await listFiles(parentId ?? 'uploads/', signal)).map((asset) => toManagedAsset(asset, parentId))
      return { data, meta: { total: data.length, totalPage: 1 } }
    },
    async upload(file, { parentId, onProgress, signal }) {
      const asset = await uploadFile(file, { signal, onProgress })
      return toManagedAsset(asset, parentId)
    },
    async remove({ id, signal }) {
      await deleteFile(id, signal)
    },
  },
  values: {
    async fromModel(value) {
      return toManagedAsset(storedAssetSchema.parse(value))
    },
    async toModel(asset) {
      if (asset.kind !== 'file') throw new Error('Folders cannot be persisted as input asset values.')
      return storedAssetSchema.parse({
        kind: 'file',
        id: asset.id,
        url: asset.previewUrl,
        name: asset.name,
        ...(asset.mimeType === undefined ? {} : { mimeType: asset.mimeType }),
        ...(asset.size === undefined ? {} : { size: asset.size }),
        ...(asset.updatedAt === undefined ? {} : { updatedAt: asset.updatedAt }),
        ...(asset.metadata === undefined ? {} : { metadata: asset.metadata }),
      })
    },
  },
}

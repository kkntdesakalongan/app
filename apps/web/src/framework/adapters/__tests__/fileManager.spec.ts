import { describe, expect, it, vi } from 'vitest'
import { fileManagerOptions } from '../fileManager'

const { listFiles, uploadFile } = vi.hoisted(() => ({
  listFiles: vi.fn(),
  uploadFile: vi.fn(),
}))
vi.mock('../storage', async (importOriginal) => ({ ...(await importOriginal<typeof import('../storage')>()), listFiles, uploadFile }))

const asset = {
  kind: 'file' as const,
  id: 'uploads/a.png',
  url: 'https://api.test/files/object?key=uploads%2Fa.png',
  name: 'a.png',
  mimeType: 'image/png',
  size: 12,
  updatedAt: '2026-07-29T00:00:00.000Z',
}

describe('file manager value adapter', () => {
  it('round trips an exact API asset without aliases', async () => {
    const managed = await fileManagerOptions.values.fromModel(asset)
    expect(managed).toMatchObject({
      kind: 'file',
      id: asset.id,
      previewUrl: asset.url,
      name: 'a.png',
      mimeType: 'image/png',
    })
    if (!managed) throw new Error('The file manager rejected a valid asset.')
    await expect(fileManagerOptions.values.toModel(managed)).resolves.toEqual(asset)
    await expect(fileManagerOptions.values.fromModel({ ...asset, url: '/files/a.png' })).rejects.toThrow()
  })

  it('lists API assets through the app storage adapter', async () => {
    const signal = new AbortController().signal
    listFiles.mockResolvedValueOnce([asset])

    await expect(fileManagerOptions.operations.list({ parentId: 'uploads/', signal })).resolves.toMatchObject({
      data: [{ id: asset.id, name: 'a.png', previewUrl: asset.url }],
      meta: { total: 1, totalPage: 1 },
    })
  })

  it('returns an uploaded API asset and keeps folders out of model values', async () => {
    uploadFile.mockResolvedValueOnce(asset)
    const uploaded = await fileManagerOptions.operations.upload?.(new File(['x'], 'a.png'), { parentId: 'uploads/' })
    expect(uploaded).toMatchObject({ id: asset.id, previewUrl: asset.url })
    await expect(fileManagerOptions.values.toModel({ kind: 'folder', id: 'uploads/folder/', name: 'folder' })).rejects.toThrow()
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { computed } from 'vue'
import { permissions } from '@/stores/permissions'

import { clearIdentity, identity, identityStatus, loadIdentity, refreshIdentity } from './identity'

const meGet = vi.fn<typeof fetch>()

function profile(userId: string, grants: string[]) {
  return Response.json({ data: { userId, user: { id: userId, name: 'User', email: 'user@example.com', statusCode: 'active' }, roleCodes: [], permissions: grants } })
}

describe('browser identity', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    meGet.mockReset()
    vi.stubGlobal('fetch', meGet)
  })

  afterEach(() => {
    clearIdentity()
    vi.unstubAllGlobals()
  })

  it('shares one in-flight /me request and builds memory permissions', async () => {
    let resolve: (response: Response) => void = () => undefined
    meGet.mockReturnValue(
      new Promise<Response>((accept) => {
        resolve = accept
      })
    )

    const first = refreshIdentity()
    const second = loadIdentity()
    expect(meGet).toHaveBeenCalledOnce()

    resolve(profile('user-1', ['view-users', 'create-rtm']))
    await expect(first).resolves.toMatchObject({ userId: 'user-1' })
    await expect(second).resolves.toMatchObject({ userId: 'user-1' })
    expect(identityStatus.value).toBe('authenticated')
    expect(permissions().can('view-users')).toBe(true)
    expect(permissions().can('create-rtm')).toBe(true)
    expect(permissions().can('update-users')).toBe(false)
  })

  it('refreshes identity and replaces the permission set', async () => {
    meGet.mockResolvedValueOnce(profile('user-1', ['create-users'])).mockResolvedValueOnce(profile('user-2', []))
    const canCreate = computed(() => permissions().can('create-users'))

    expect(canCreate.value).toBe(false)
    await refreshIdentity()
    expect(canCreate.value).toBe(true)
    const refreshed = await refreshIdentity()

    expect(refreshed?.userId).toBe('user-2')
    expect(canCreate.value).toBe(false)
  })

  it('clears identity and permissions on logout', async () => {
    meGet.mockResolvedValue(profile('user-1', ['view-users']))
    await refreshIdentity()
    const canView = computed(() => permissions().can('view-users'))
    expect(canView.value).toBe(true)

    clearIdentity()

    expect(identity.value).toBeNull()
    expect(identityStatus.value).toBe('anonymous')
    expect(canView.value).toBe(false)
  })

  it('maps a 401 to anonymous without marking the load failed', async () => {
    meGet.mockResolvedValue(Response.json({ error: 'unauthorized' }, { status: 401 }))

    await expect(refreshIdentity()).resolves.toBeNull()

    expect(identityStatus.value).toBe('anonymous')
  })

  it('keeps non-401 failures distinct from anonymous state', async () => {
    const error = new Error('network failure')
    meGet.mockRejectedValue(error)

    await expect(refreshIdentity()).rejects.toBe(error)

    expect(identityStatus.value).toBe('failed')
    expect(identity.value).toBeNull()
    await expect(loadIdentity()).rejects.toBe(error)
    expect(meGet).toHaveBeenCalledOnce()
  })
})

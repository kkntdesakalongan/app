import { describe, expect, it, vi } from 'vitest'
import type { RouteLocationNormalized } from 'vue-router'
import { legacyViewRedirect, normalizeHashUrl, normalizeLegacyHashLocation } from '../legacy-urls'

const location = (query: Record<string, string | string[]>) => ({ path: '/', query }) as unknown as RouteLocationNormalized

describe('legacy hash URLs', () => {
  it('rewrites a hash route to its history-mode path', () => {
    expect(normalizeHashUrl('https://app.test/#/settings/roles?page=2')).toBe('/settings/roles?page=2')
    expect(normalizeHashUrl('https://app.test/settings/roles')).toBeUndefined()
  })

  it('replaces the browser location on boot without adding history entries', () => {
    const replaceState = vi.fn()
    normalizeLegacyHashLocation({
      location: { href: 'https://app.test/#/settings/roles' },
      history: { state: { key: 1 }, replaceState },
    } as unknown as Window)

    expect(replaceState).toHaveBeenCalledWith({ key: 1 }, '', '/settings/roles')
  })

  it('leaves history-mode locations alone', () => {
    const replaceState = vi.fn()
    normalizeLegacyHashLocation({
      location: { href: 'https://app.test/settings/roles' },
      history: { state: null, replaceState },
    } as unknown as Window)

    expect(replaceState).not.toHaveBeenCalled()
  })
})

describe('old record paths', () => {
  it.each(['roles', 'users'])('redirects old %s bookmarks and keeps their query and hash', (feature) => {
    const path = `/settings/${feature}/7`
    const query = { tab: ['summary', 'metadata'], flag: null }
    const hash = '#activity'
    expect(legacyViewRedirect({ ...location({}), path, query, hash })).toEqual({ path: `${path}/detail`, query, hash })
    expect(legacyViewRedirect({ ...location({}), path: `/settings/${feature}/create` })).toBeUndefined()
  })
})

describe('legacy roles query-state URLs', () => {
  it('ignores routes without the legacy view parameter', () => {
    expect(legacyViewRedirect(location({}))).toBeUndefined()
  })

  it('redirects every known view to its route', () => {
    expect(legacyViewRedirect(location({ roles_view: 'list' }))).toEqual({ path: '/settings/roles', query: {} })
    expect(legacyViewRedirect(location({ roles_view: 'detail', roles_id: '7' }))).toEqual({ path: '/settings/roles/7/detail', query: {} })
    expect(legacyViewRedirect(location({ roles_view: 'update', roles_id: '7' }))).toEqual({ path: '/settings/roles/7/edit', query: {} })
  })

  it('preserves unrelated query values', () => {
    expect(legacyViewRedirect(location({ roles_view: 'list', tab: 'summary' }))).toEqual({
      path: '/settings/roles',
      query: { tab: 'summary' },
    })
  })

  it('falls back to the list with a diagnostic for unknown or malformed views', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)

    expect(legacyViewRedirect(location({ roles_view: 'archive' }))).toEqual({ path: '/settings/roles', query: {} })
    expect(legacyViewRedirect(location({ roles_view: 'create' }))).toEqual({ path: '/settings/roles', query: {} })
    expect(legacyViewRedirect(location({ roles_view: 'detail' }))).toEqual({ path: '/settings/roles', query: {} })
    expect(warn).toHaveBeenCalledTimes(3)

    warn.mockRestore()
  })

  it('accepts repeated query parameters', () => {
    expect(legacyViewRedirect(location({ roles_view: ['detail'], roles_id: ['7'] }))).toEqual({
      path: '/settings/roles/7/detail',
      query: {},
    })
  })
})

describe('legacy users query-state URLs', () => {
  it('redirects the views the users screen supported', () => {
    expect(legacyViewRedirect(location({ users_view: 'list' }))).toEqual({ path: '/settings/users', query: {} })
    expect(legacyViewRedirect(location({ users_view: 'detail', users_id: '7' }))).toEqual({ path: '/settings/users/7/detail', query: {} })
    expect(legacyViewRedirect(location({ users_view: 'update', users_id: '7' }))).toEqual({ path: '/settings/users/7/edit', query: {} })
  })

  it('falls back to the users list for views the backend never supported', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)

    expect(legacyViewRedirect(location({ users_view: 'create' }))).toEqual({ path: '/settings/users', query: {} })
    expect(warn).toHaveBeenCalledOnce()

    warn.mockRestore()
  })
})

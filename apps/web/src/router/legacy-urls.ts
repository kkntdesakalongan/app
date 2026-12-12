/**
 * Compatibility for URLs produced before filesystem routes owned navigation.
 *
 * Two shapes are normalized:
 *
 *  - hash URLs from the previous `createWebHashHistory` router
 *    (`/#/settings/roles?x=1` -> `/settings/roles?x=1`);
 *  - the roles query-state dispatcher (`?roles_view=detail&roles_id=1`), which
 *    is rewritten to the real path. Unrelated query values are preserved, and
 *    an unrecognized view lands on the list with a diagnostic instead of a
 *    blank screen.
 */
import type { RouteLocationNormalized, RouteLocationRaw } from 'vue-router'

export function normalizeHashUrl(url: string): string | undefined {
  const hashIndex = url.indexOf('#/')
  if (hashIndex === -1) return undefined
  const target = url.slice(hashIndex + 1)
  return target.startsWith('/') ? target : `/${target}`
}

/** Rewrites `location.href` on boot when it still carries a hash route. */
export function normalizeLegacyHashLocation(windowRef: Window = window): void {
  const normalized = normalizeHashUrl(windowRef.location.href)
  if (!normalized) return
  windowRef.history.replaceState(windowRef.history.state, '', normalized)
}

type ViewPaths = Record<string, ((id: string) => string) | undefined>

/** One entry per migrated feature that used the query-state dispatcher. */
const legacyFeatures: { name: string; base: string; views: ViewPaths }[] = [
  {
    name: 'roles',
    base: '/settings/roles',
    views: {
      list: () => '/settings/roles',
      detail: (id) => `/settings/roles/${encodeURIComponent(id)}/detail`,
      update: (id) => `/settings/roles/${encodeURIComponent(id)}/edit`,
    },
  },
  {
    name: 'users',
    base: '/settings/users',
    views: {
      list: () => '/settings/users',
      detail: (id) => `/settings/users/${encodeURIComponent(id)}/detail`,
      update: (id) => `/settings/users/${encodeURIComponent(id)}/edit`,
    },
  },
]

function single(value: unknown): string | undefined {
  const resolved = Array.isArray(value) ? value[0] : value
  return resolved == null ? undefined : String(resolved)
}

export function legacyViewRedirect(to: RouteLocationNormalized): RouteLocationRaw | undefined {
  for (const feature of legacyFeatures) {
    const requested = single(to.query[`${feature.name}_view`])
    if (requested === undefined) continue

    const query = { ...to.query }
    delete query[`${feature.name}_view`]
    delete query[`${feature.name}_id`]

    const id = single(to.query[`${feature.name}_id`])
    const build = feature.views[requested]

    if (!build) {
      console.warn(`[web] Unknown legacy ${feature.name} view "${requested}"; showing the ${feature.name} list.`)
      return { path: feature.base, query }
    }
    if ((requested === 'detail' || requested === 'update') && !id) {
      console.warn(`[web] Legacy ${feature.name} view "${requested}" had no ${feature.name}_id; showing the ${feature.name} list.`)
      return { path: feature.base, query }
    }

    // List/create builders intentionally ignore identity. Detail/update have
    // already returned above when no identity exists.
    if (id === undefined) return { path: build(''), query }
    return { path: build(id), query }
  }

  const legacyDetail = /^\/settings\/(?:roles|users)\/([^/]+)\/?$/.exec(to.path)
  if (legacyDetail && legacyDetail[1] !== 'create') {
    return { path: `${to.path.replace(/\/$/, '')}/detail`, query: to.query, hash: to.hash }
  }
  return undefined
}

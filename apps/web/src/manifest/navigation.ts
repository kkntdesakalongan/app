import * as api from '../framework/api/permissions'
import { defineNavigation, type NavigationDirect, type NavigationEntry, type NavigationIcon, type NavigationModule } from './contract'

export const navigation = defineNavigation([
  { kind: 'standalone', name: 'dashboard', title: 'Dasbor', icon: 'home', description: 'Dasbor', routes: [{ to: { name: 'dashboard' }, permission: null, title: 'Dasbor', icon: 'home' }] },
  {
    kind: 'standalone',
    name: 'map-pins',
    title: 'Pin Peta',
    description: 'Pin Peta',
    icon: 'map-pin',
    routes: [{ to: { name: 'map-pins' }, permission: api.permission('GET', '/map-pins/list'), title: 'Pin Peta', icon: 'map-pin' }],
  },
  {
    kind: 'standalone',
    name: 'disaster-reports',
    title: 'Laporan Bencana',
    description: 'Laporan Bencana',
    icon: 'alarm-warning',
    routes: [{ to: { name: 'disaster-reports' }, permission: api.permission('GET', '/disaster-reports/list'), title: 'Laporan Bencana', icon: 'alarm-warning' }],
  },
  {
    kind: 'module',
    name: 'master',
    title: 'Master',
    description: 'Master',
    icon: 'folder',
    routes: [{ to: { name: 'master-report-categories' }, permission: api.permission('GET', '/report-categories/list'), title: 'Kategori Laporan', icon: 'folder' }],
  },
  {
    kind: 'module',
    name: 'settings',
    title: 'Pengaturan',
    icon: 'settings',
    description: 'Pengaturan',
    routes: [
      { to: { name: 'settings-users' }, permission: api.permission('GET', '/users/list'), title: 'Pengguna', icon: 'folder' },
      { to: { name: 'settings-roles' }, permission: api.permission('GET', '/roles/list'), title: 'Peran', icon: 'folder' },
      { to: { name: 'settings-gis-data' }, permission: api.permission('GET', '/gis-data/list'), title: 'Data GIS', icon: 'folder' },
      { to: { name: 'settings-permissions' }, permission: api.permission('GET', '/permissions/list'), title: 'Izin', icon: 'folder' },
    ],
  },
] as const satisfies readonly NavigationModule[])

export type VisibleNavigationRoute = { name: string; to: NavigationDirect['to']; title: string; icon: NavigationIcon; aliases?: readonly string[] }
export type VisibleNavigationEntry = { separator: true; name: string } | VisibleNavigationRoute
export type VisibleNavigationModule = Omit<(typeof navigation)[number], 'routes'> & { routes: VisibleNavigationEntry[] }

export function visibleNavigation(allows: (permission: string) => boolean): VisibleNavigationModule[] {
  return navigation.flatMap((module) => {
    const routes: VisibleNavigationEntry[] = []
    const entries: readonly NavigationEntry[] = module.routes
    for (const entry of entries) {
      if ('separator' in entry) {
        if (routes.length && !('separator' in routes.at(-1)!)) routes.push({ separator: true, name: entry.separator })
        continue
      }
      if (!('to' in entry)) continue
      const permission: string | null = entry.permission
      if (permission !== null && !allows(permission)) continue
      const to = entry.to
      const aliases = entry.aliases
      routes.push({ name: to.name, to, title: entry.title, icon: entry.icon, ...(aliases ? { aliases } : {}) })
    }
    if (routes.at(-1) && 'separator' in routes.at(-1)!) routes.pop()
    return routes.length ? [{ ...module, routes }] : []
  })
}

export function matchesNavigationPath(path: string, entryPath: string) {
  return path === entryPath || path.startsWith(`${entryPath}/`)
}

export function activeNavigationEntry(
  path: string,
  resolve: (to: VisibleNavigationRoute['to']) => { path: string },
  modules: readonly VisibleNavigationModule[]
): { module: VisibleNavigationModule; entry: VisibleNavigationRoute } | undefined {
  let match: { module: VisibleNavigationModule; entry: VisibleNavigationRoute; pathLength: number } | undefined
  for (const module of modules) {
    for (const entry of module.routes) {
      if ('separator' in entry) continue
      const entryPath = resolve(entry.to).path
      if (matchesNavigationPath(path, entryPath) && (!match || entryPath.length > match.pathLength)) {
        match = { module, entry, pathLength: entryPath.length }
      }
    }
  }
  return match ? { module: match.module, entry: match.entry } : undefined
}

export function activeNavigationModule(path: string, resolve: (to: VisibleNavigationRoute['to']) => { path: string }, allows: (permission: string) => boolean): string | undefined {
  return activeNavigationEntry(path, resolve, visibleNavigation(allows))?.module.name
}

import { describe, expect, it } from 'vitest'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { activeNavigationModule, matchesNavigationPath, navigation, visibleNavigation } from '../navigation'

const appRoot = process.cwd()
const requireApi = createRequire(join(appRoot, '../api/package.json'))
const { permissionByCode } = requireApi('./src/authorization/catalog.ts')

describe('navigation entrypoints', () => {
  it('matches entrypoint subtrees at segment boundaries', () => {
    const paths: Record<string, string> = {
      dashboard: '/dashboard',
      'settings-users': '/settings/users',
      'settings-roles': '/settings/roles',
    }
    const resolve = (to: unknown) => ({ path: paths[(to as { name: string }).name] ?? '/' })

    expect(activeNavigationModule('/settings/roles/7/detail', resolve, () => true)).toBe('settings')
    expect(activeNavigationModule('/settings/role', resolve, () => true)).toBeUndefined()
    expect(matchesNavigationPath('/settings/users/7/detail', '/settings/users')).toBe(true)
    expect(matchesNavigationPath('/settings/users-archived', '/settings/users')).toBe(false)
  })

  it('keeps public routes visible and shows only granted settings routes', () => {
    const routeNames = (can: (permission: string | null) => boolean) =>
      visibleNavigation(can)
        .flatMap((module) => module.routes)
        .flatMap((entry) => ('separator' in entry ? [] : [entry.name]))

    expect(routeNames(() => false)).toEqual(['dashboard'])
    expect(routeNames((permission) => permission === 'list-users')).toEqual(['dashboard', 'settings-users'])
  })

  it('uses active catalog codes for every guarded entrypoint', () => {
    const codes: string[] = []
    for (const module of navigation) {
      for (const entry of module.routes) {
        if (!('separator' in entry) && 'permission' in entry && entry.permission !== null) codes.push(entry.permission)
      }
    }

    expect(codes.filter((code) => !(code in permissionByCode))).toEqual([])
    expect(codes.every((code) => permissionByCode[code as keyof typeof permissionByCode].permission.active)).toBe(true)
  })
})

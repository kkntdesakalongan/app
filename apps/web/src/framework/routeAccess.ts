import type { ResourceOperation, ResourceRouteRequirement } from '@southneuhof/loom'
import type { RouteMap } from 'vue-router'
import { permission } from './api/permissions'

const route = <N extends keyof RouteMap>(name: N, permission: string) => ({ route: { name }, permission })

const recordRoute = <N extends keyof RouteMap, P extends RouteMap[N]['paramsRaw']>(name: N, permission: string, params: (id: string) => P) => ({
  route: { name, params },
  permission,
})

export const userRoutes = {
  list: route('settings-users', permission('GET', '/users/list')),
  create: route('settings-users-create', permission('POST', '/users/create')),
  detail: recordRoute('settings-users-detail', permission('GET', '/users/detail/{id}'), (id) => ({ userId: id })),
  update: recordRoute('settings-users-edit', permission('PATCH', '/users/update/{id}'), (id) => ({ userId: id })),
} as const

export const roleRoutes = {
  list: route('settings-roles', permission('GET', '/roles/list')),
  create: route('settings-roles-create', permission('POST', '/roles/create')),
  detail: recordRoute('settings-roles-detail', permission('GET', '/roles/detail/{id}'), (id) => ({ roleId: id })),
  update: recordRoute('settings-roles-edit', permission('PATCH', '/roles/update/{id}'), (id) => ({ roleId: id })),
} as const

export const permissionRoutes = {
  list: route('settings-permissions', permission('GET', '/permissions/list')),
  detail: recordRoute('settings-permissions-detail', permission('GET', '/permissions/detail/{id}'), (id) => ({ permissionId: id })),
} as const

export const gisDataRoutes = {
  list: route('settings-gis-data', permission('GET', '/gis-data/list')),
  detail: recordRoute('settings-gis-data-detail', permission('GET', '/gis-data/detail/{id}'), (code) => ({ code })),
  update: recordRoute('settings-gis-data-edit', permission('PATCH', '/gis-data/update/{id}'), (code) => ({ code })),
} as const

export const mapPinRoutes = {
  list: route('map-pins', permission('GET', '/map-pins/list')),
  create: route('map-pins-create', permission('POST', '/map-pins/create')),
  detail: recordRoute('map-pins-detail', permission('GET', '/map-pins/detail/{id}'), (id) => ({ id })),
  update: recordRoute('map-pins-edit', permission('PATCH', '/map-pins/update/{id}'), (id) => ({ id })),
} as const

export const reportCategoryRoutes = {
  list: route('master-report-categories', permission('GET', '/report-categories/list')),
  create: route('master-report-categories-create', permission('POST', '/report-categories/create')),
  detail: recordRoute('master-report-categories-detail', permission('GET', '/report-categories/detail/{id}'), (id) => ({ id })),
  update: recordRoute('master-report-categories-edit', permission('PATCH', '/report-categories/update/{id}'), (id) => ({ id })),
} as const

export const disasterReportRoutes = {
  list: route('disaster-reports', permission('GET', '/disaster-reports/list')),
  detail: recordRoute('disaster-reports-detail', permission('GET', '/disaster-reports/detail/{id}'), (id) => ({ id })),
  update: recordRoute('disaster-reports-edit', permission('PATCH', '/disaster-reports/update/{id}'), (id) => ({ id })),
} as const

export const listRolePermissions = permission('GET', '/roles/{roleId}/permissions')
export const listRoleAssignments = permission('GET', '/users/{userId}/role-assignments')

type RoutePolicies = Partial<Record<ResourceOperation, { route: { name: string }; permission: string }>>
const resources: Record<string, RoutePolicies> = {
  users: userRoutes,
  roles: roleRoutes,
  'gis-data': gisDataRoutes,
  'map-pins': mapPinRoutes,
  'report-categories': reportCategoryRoutes,
  'disaster-reports': disasterReportRoutes,
  permissions: permissionRoutes,
}
export const routeAccess: ResourceRouteRequirement[] = Object.entries(resources).flatMap(([resourceKey, operations]) =>
  Object.entries(operations).map(([operation, { route, permission }]) => ({ name: route.name, resourceKey, operation, permissions: [permission] }))
)

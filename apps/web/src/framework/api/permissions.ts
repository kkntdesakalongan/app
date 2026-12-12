import { operationPermissions } from '../../api/meta'

type PermissionKey = keyof typeof operationPermissions
type PermissionMethod = PermissionKey extends `${infer Method} ${string}` ? Method : never

export function permission<M extends PermissionMethod, P extends string>(
  method: M,
  path: P & (`${M} ${P}` extends PermissionKey ? P : never)
): (typeof operationPermissions)[`${M} ${P}` & PermissionKey] {
  return operationPermissions[`${method} ${path}` as `${M} ${P}` & PermissionKey]
}

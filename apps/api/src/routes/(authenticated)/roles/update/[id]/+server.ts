import { update } from '@southneuhof/sprindle'
import { invalidateIdentityCache } from '../../../../../authorization/identity-cache'
import { requirePermission } from '../../../../../identity'

export const PATCH = update({
  ...requirePermission('update-roles'),
  after: ({ response }) => { if (response.ok) invalidateIdentityCache() },
})

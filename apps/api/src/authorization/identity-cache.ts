import type { OrgIdentity } from '../authorization'

export const identityCache = new Map<string, { expiresAt: number; value: Promise<OrgIdentity | null> }>()

export function invalidateIdentityCache(userId?: string) {
  if (userId === undefined) identityCache.clear()
  else identityCache.delete(userId)
}

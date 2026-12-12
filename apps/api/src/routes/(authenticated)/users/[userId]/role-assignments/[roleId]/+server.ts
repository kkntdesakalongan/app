import { errorEnvelopeSchema, forScope, HttpError, notFound } from '@southneuhof/sprindle'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { invalidateIdentityCache } from '../../../../../../authorization/identity-cache'
import { getDb } from '../../../../../../db'
import { requireOrgIdentity, requirePermission } from '../../../../../../identity'
import { roleAssignments, roles } from '../../../../roles/roles.table'
import { listRoleAssignments, roleAssignmentsResponse } from '../role-assignments'
import { users } from '../../../users.table'
import type { Scope, RouteArgs } from './$types'

const { defineRoute } = forScope<Scope>()

function now() {
  return new Date().toISOString()
}

async function setRoleAssignment(actorUserId: string, userId: string, roleId: string, active: boolean) {
  await getDb().transaction(async (tx) => {
    const foundRole = (await tx.select().from(roles).where(eq(roles.id, roleId)).limit(1))[0]
    if (!foundRole) throw notFound()
    if (active && !foundRole.active) throw new HttpError(422, 'role_inactive')
    const existing = (await tx.select().from(roleAssignments).where(and(
      eq(roleAssignments.userId, userId),
      eq(roleAssignments.roleId, roleId),
    )).limit(1))[0]
    if (active) {
      if (existing?.active) return
      if (existing) {
        await tx.update(roleAssignments).set({ active: true, updatedAt: now(), updatedByUserId: actorUserId }).where(eq(roleAssignments.id, existing.id))
        return
      }
      await tx.insert(roleAssignments).values({
        userId,
        roleId,
        active: true,
        createdByUserId: actorUserId,
        updatedByUserId: actorUserId,
      })
      return
    }
    if (existing?.active) {
      await tx.update(roleAssignments).set({ active: false, updatedAt: now(), updatedByUserId: actorUserId }).where(eq(roleAssignments.id, existing.id))
    }
  })
  invalidateIdentityCache(userId)
  return listRoleAssignments(userId)
}

const change = (active: boolean) => async (args: RouteArgs) => {
  const found = (await getDb().select({ id: users.id }).from(users).where(eq(users.id, args.params.userId)).limit(1))[0]
  if (!found) throw notFound()
  return { data: await setRoleAssignment((await requireOrgIdentity(args)).userId, args.params.userId, args.params.roleId, active) }
}

export const PUT = defineRoute({
  ...requirePermission('create-role-assignments'),
  response: roleAssignmentsResponse,
  errors: { 422: errorEnvelopeSchema.extend({ error: z.literal('role_inactive') }) },
  action: change(true),
})
export const DELETE = defineRoute({
  ...requirePermission('delete-role-assignments'),
  response: roleAssignmentsResponse,
  action: change(false),
})

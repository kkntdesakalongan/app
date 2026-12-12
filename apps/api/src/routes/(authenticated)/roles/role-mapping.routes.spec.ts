import { afterAll, expect, it } from 'vitest'
import { and, eq, inArray } from 'drizzle-orm'
import { app } from '../../../app'
import { closeDb, getDb } from '../../../db'
import { cleanupSessions, createSystemSession, testId } from '../../../testing/session'
import { permissions } from '../permissions/permissions.table'
import { roleAssignments, rolePermissions, roles } from './roles.table'
import { users } from '../users/users.table'

afterAll(() => closeDb())

it('paginates active permissions and protects mapping writes', async () => {
  const db = getDb()
  const admin = await createSystemSession(['list-role-permissions', 'create-role-permissions', 'delete-role-permissions'])
  const reader = await createSystemSession(['list-role-permissions'])
  const roleId = testId('mapping-role')
  const prefix = testId('mapping-permission')
  const fixtures = Array.from({ length: 12 }, (_, index) => ({
    id: `${prefix}-${String(index).padStart(2, '0')}`,
    permissionCode: `${prefix}-${String(index).padStart(2, '0')}`,
    name: 'Same name',
    description: `${prefix} description`,
    active: index < 11,
  }))
  const request = (query = '', cookie = admin.cookie) => app.request(`/roles/${roleId}/permissions${query}`, { headers: { Cookie: cookie } })
  const write = (method: string, cookie = admin.cookie) => app.request(`/roles/${roleId}/permissions/${fixtures[0]!.id}`, { method, headers: { Cookie: cookie } })
  const stored = () => db.select({ active: rolePermissions.active }).from(rolePermissions).where(and(eq(rolePermissions.roleId, roleId), eq(rolePermissions.permissionId, fixtures[0]!.id)))
  try {
    await db.insert(roles).values({ id: roleId, roleCode: roleId, name: 'Mapping role' })
    await db.insert(permissions).values(fixtures)
    const first = await request(`?search=${prefix}`)
    expect(first.status).toBe(200)
    expect(await first.json()).toMatchObject({ meta: { page: 1, pageSize: 10, total: 11 }, data: fixtures.slice(0, 10).map(({ id }) => ({ id, assigned: false })) })
    const second = await (await request(`?search=${prefix}&page=2&pageSize=10`)).json()
    expect(second.meta).toEqual({ page: 2, pageSize: 10, total: 11 })
    expect(second.data.map((row: { id: string }) => row.id)).toEqual([fixtures[10]!.id])
    expect(await (await request(`?search=${prefix}&page=3&pageSize=10`)).json()).toMatchObject({ meta: { page: 3, pageSize: 10, total: 11 }, data: [] })
    const sorted = await (await request(`?search=${prefix}&pageSize=2&sort=permissionCode&order=desc`)).json()
    expect(sorted.data.map((row: { id: string }) => row.id)).toEqual([fixtures[10]!.id, fixtures[9]!.id])
    const tied = await (await request(`?search=${prefix}&pageSize=2&sort=name&order=desc`)).json()
    expect(tied.data.map((row: { id: string }) => row.id)).toEqual([fixtures[0]!.id, fixtures[1]!.id])
    const large = await request(`?search=${prefix}&pageSize=200`)
    expect(large.status).toBe(200)
    expect(await large.json()).toMatchObject({ meta: { page: 1, pageSize: 200, total: 11 }, data: fixtures.slice(0, 11).map(({ id }) => ({ id, assigned: false })) })
    for (const query of ['page=0', 'page=1.5', 'pageSize=0', 'pageSize=201', 'pageSize=bad', 'sort=unknown', 'order=bad']) {
      expect((await request(`?${query}`)).status, query).toBe(400)
    }
    expect((await request('', '')).status).toBe(401)
    expect((await write('PUT', reader.cookie)).status).toBe(403)
    expect(await stored()).toEqual([])
    expect((await write('PUT')).status).toBe(200)
    expect(await stored()).toEqual([{ active: true }])
    expect((await (await request(`?search=${fixtures[0]!.permissionCode}`)).json()).data[0].assigned).toBe(true)
    expect((await write('DELETE', reader.cookie)).status).toBe(403)
    expect(await stored()).toEqual([{ active: true }])
    expect((await write('DELETE')).status).toBe(200)
    expect(await stored()).toEqual([{ active: false }])
    expect((await (await request(`?search=${fixtures[0]!.permissionCode}`)).json()).data[0].assigned).toBe(false)
  } finally {
    await db.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId))
    await db.delete(roles).where(eq(roles.id, roleId))
    await db.delete(permissions).where(inArray(permissions.id, fixtures.map(({ id }) => id)))
    await cleanupSessions()
  }
}, 60_000)

it('changes role assignments only for the user in the route', async () => {
  const db = getDb()
  const editor = await createSystemSession(['list-role-assignments', 'create-role-assignments', 'delete-role-assignments'])
  const reader = await createSystemSession(['list-role-assignments'])
  const targetSession = await createSystemSession([], 'assignment-target')
  const target = targetSession.userId
  const other = testId('other-user')
  const roleId = testId('assigned-role')
  const permissionId = testId('assignment-permission')
  const request = (userId: string, method = 'GET', cookie = editor.cookie) => {
    const base = `/users/${userId}/role-assignments`
    return app.request(method === 'GET' ? base : `${base}/${roleId}`, { method, headers: { Cookie: cookie } })
  }
  const stored = () => db.select({ userId: roleAssignments.userId, active: roleAssignments.active })
    .from(roleAssignments).where(eq(roleAssignments.roleId, roleId)).orderBy(roleAssignments.userId)
  const listUsers = () => app.request('/users/list', { headers: { Cookie: targetSession.cookie } })

  try {
    await db.insert(users).values({ id: other, name: other, email: `${other}@example.invalid` })
    await db.insert(roles).values({ id: roleId, roleCode: roleId, name: 'Assigned role' })
    await db.insert(permissions).values({ id: permissionId, permissionCode: 'list-users', name: 'List users' }).onConflictDoNothing()
    const [permission] = await db.select({ id: permissions.id }).from(permissions).where(eq(permissions.permissionCode, 'list-users'))
    await db.insert(rolePermissions).values({ roleId, permissionId: permission!.id })
    await db.insert(roleAssignments).values({ userId: other, roleId })
    expect((await listUsers()).status).toBe(403)

    const targetList = await request(target, 'GET', reader.cookie)
    expect(targetList.status).toBe(200)
    expect(await targetList.json()).toEqual({ data: expect.arrayContaining([
      expect.objectContaining({ id: roleId, assigned: false }),
    ]) })
    expect((await request(target, 'PUT', reader.cookie)).status).toBe(403)
    expect(await stored()).toEqual([{ userId: other, active: true }])

    const grant = await request(target, 'PUT')
    expect(grant.status).toBe(200)
    expect((await grant.json()).data).toContainEqual(expect.objectContaining({ id: roleId, assigned: true }))
    expect(await stored()).toEqual([{ userId: target, active: true }, { userId: other, active: true }])
    expect((await listUsers()).status).toBe(200)

    expect((await request(target, 'DELETE', reader.cookie)).status).toBe(403)
    expect(await stored()).toEqual([{ userId: target, active: true }, { userId: other, active: true }])

    const revoke = await request(target, 'DELETE')
    expect(revoke.status).toBe(200)
    expect((await revoke.json()).data).toContainEqual(expect.objectContaining({ id: roleId, assigned: false }))
    expect(await stored()).toEqual([{ userId: target, active: false }, { userId: other, active: true }])
    expect((await listUsers()).status).toBe(403)
  } finally {
    await db.delete(roleAssignments).where(eq(roleAssignments.roleId, roleId))
    await db.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId))
    await db.delete(roles).where(eq(roles.id, roleId))
    await db.delete(permissions).where(eq(permissions.id, permissionId))
    await db.delete(users).where(eq(users.id, other))
    await cleanupSessions()
  }
})

it('keeps a role with active assignments and reports their count', async () => {
  const db = getDb()
  const actor = await createSystemSession(['delete-roles'], 'role-delete')
  const roleId = testId('role-in-use')
  const request = () => app.request(`/roles/delete/${roleId}`, { method: 'DELETE', headers: { Cookie: actor.cookie } })
  try {
    await db.insert(roles).values({ id: roleId, roleCode: roleId, name: 'Role in use' })
    await db.insert(roleAssignments).values({ userId: actor.userId, roleId })
    const blocked = await request()
    expect(blocked.status).toBe(409)
    expect(await blocked.json()).toEqual({
      error: 'role_in_use',
      message: 'The role has active assignments.',
      details: { assignmentCount: 1 },
    })
    expect(await db.select({ id: roles.id }).from(roles).where(eq(roles.id, roleId))).toEqual([{ id: roleId }])
    await db.update(roleAssignments).set({ active: false }).where(eq(roleAssignments.roleId, roleId))
    const deleted = await request()
    expect(deleted.status).toBe(200)
    expect(await deleted.json()).toEqual({ ok: true })
    expect(await db.select({ id: roles.id }).from(roles).where(eq(roles.id, roleId))).toEqual([])
  } finally {
    await db.delete(roleAssignments).where(eq(roleAssignments.roleId, roleId))
    await db.delete(roles).where(eq(roles.id, roleId))
    await cleanupSessions()
  }
})

import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { permissions } from '@/stores/permissions'
import { accessAdapter } from './bundle'

beforeEach(() => setActivePinia(createPinia()))

describe('web access adapter', () => {
  it('uses the view grant for detail and server operations for row mutations', () => {
    permissions().build(['view-projects', 'manage-projects'])
    const record = { id: 'project-1', allowedOperations: ['update'] }

    expect(accessAdapter.allows({ operation: 'detail', permission: 'view-projects', record })).toBe(true)
    expect(accessAdapter.allows({ operation: 'detail', permission: 'view-private-projects', record: { allowedOperations: ['detail'] } })).toBe(false)
    expect(accessAdapter.allows({ operation: 'update', permission: 'manage-projects', record })).toBe(true)
    expect(accessAdapter.allows({ operation: 'delete', permission: 'manage-projects', record })).toBe(false)
  })

  it('checks exact effective grants for collections and records without a policy', () => {
    permissions().build(['list-projects', 'create-projects', 'detail-users'])
    const record = { allowedOperations: ['update'] }

    expect(accessAdapter.allows({ operation: 'list', permission: 'list-projects', record })).toBe(true)
    expect(accessAdapter.allows({ operation: 'create', permission: 'create-projects', record })).toBe(true)
    expect(accessAdapter.allows({ operation: 'list', permission: 'denied-scope', record: { allowedOperations: ['list'] } })).toBe(false)
    expect(accessAdapter.allows({ operation: 'detail', permission: 'detail-users' })).toBe(true)
    expect(accessAdapter.allows({ operation: 'detail', permission: 'users.detail' })).toBe(false)
  })

  it.each(['update', 'delete'] as const)('denies %s when the record operations are malformed or empty', (operation) => {
    expect(accessAdapter.allows({ operation, permission: null, record: { allowedOperations: operation } })).toBe(false)
    expect(accessAdapter.allows({ operation, permission: null, record: { allowedOperations: [operation, 7] } })).toBe(false)
    expect(accessAdapter.allows({ operation, permission: null, record: { allowedOperations: [] } })).toBe(false)
    expect(accessAdapter.allows({ operation, permission: null, record: {} })).toBe(true)
    expect(accessAdapter.allows({ operation, permission: null, record: { allowedOperations: [operation] } })).toBe(true)
  })
})

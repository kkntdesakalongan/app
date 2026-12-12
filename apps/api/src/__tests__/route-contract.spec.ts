import { describe, expect, it } from 'vitest'
import { app } from '../app'
import type { OpenApiDocument } from '@southneuhof/sprindle'

const routes = [
  'GET /api/auth/get-session', 'POST /api/auth/sign-in/email', 'POST /api/auth/sign-out',
  'GET /files', 'DELETE /files/object', 'GET /files/object', 'POST /files/presigned-url',
  'GET /health', 'GET /me', 'GET /openapi.json',
  'GET /permissions/detail/{id}', 'GET /permissions/list',
  'POST /roles/create', 'DELETE /roles/delete/{id}', 'GET /roles/detail/{id}', 'GET /roles/list', 'PATCH /roles/update/{id}',
  'GET /roles/{roleId}/permissions', 'DELETE /roles/{roleId}/permissions/{permissionId}', 'PUT /roles/{roleId}/permissions/{permissionId}',
  'POST /users/create', 'GET /users/detail/{id}', 'GET /users/list', 'PATCH /users/update/{id}',
  'GET /users/{userId}/role-assignments', 'DELETE /users/{userId}/role-assignments/{roleId}', 'PUT /users/{userId}/role-assignments/{roleId}',
].sort()

describe('HTTP route contract', () => {
  it('publishes the core methods and paths', async () => {
    const response = await app.request('/openapi.json')
    expect(response.status).toBe(200)
    const document = await response.json() as OpenApiDocument
    const actual = Object.entries(document.paths).flatMap(([path, methods]) => Object.keys(methods).map((method) => `${method.toUpperCase()} ${path}`)).sort()
    expect(actual).toEqual(expect.arrayContaining(routes))
  })

  it('publishes permission, paging, and domain error contracts', async () => {
    const response = await app.request('/openapi.json')
    const document: OpenApiDocument = await response.json()
    expect(document.paths['/roles/list'].get).toMatchObject({
      'x-permission': 'list-roles',
      parameters: expect.arrayContaining([
        { name: 'pageSize', in: 'query', required: false, schema: expect.objectContaining({ default: 10, minimum: 1, maximum: 200 }) },
      ]),
      responses: {
        200: { content: { 'application/json': { schema: { required: ['data', 'meta'] } } } },
        400: { content: { 'application/json': { schema: { $ref: '#/components/schemas/HttpError' } } } },
      },
    })

    expect(document.components.schemas.HttpError).toMatchObject({
      properties: { issues: { items: {
        required: ['path', 'message'],
        properties: { path: { type: 'array', items: { type: ['string', 'number'] } } },
      } } },
    })

    expect(document.paths['/roles/delete/{id}'].delete).toMatchObject({
      'x-permission': 'delete-roles',
      responses: {
        409: { content: { 'application/json': { schema: { $ref: '#/components/schemas/DeleteRolesDeleteId409' } } } },
      },
    })
    expect(document.components.schemas.DeleteRolesDeleteId409).toMatchObject({
      properties: {
        error: { const: 'role_in_use' },
        details: { properties: { assignmentCount: { type: 'integer' } }, required: ['assignmentCount'] },
      },
    })
  })

  it('keeps public and authenticated access', async () => {
    expect((await app.request('/health')).status).toBe(200)
    expect((await app.request('/openapi.json')).status).toBe(200)
    for (const path of ['/me', '/files', '/users/list', '/roles/list', '/permissions/list']) {
      expect((await app.request(path)).status).toBe(401)
    }
  })
})

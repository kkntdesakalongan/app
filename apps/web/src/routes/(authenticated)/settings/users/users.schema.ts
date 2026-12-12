import { z } from 'zod/v4'
import { api, type ApiBody } from '@/framework/api'

const createBody = api.bodySchema('POST', '/users/create').strip()
const roleId = z.string().trim().min(1)
const roleSelection = z.union([roleId, z.object({ id: roleId }).transform(({ id }) => id)])

export const createUserFormSchema = createBody.extend({
  name: z.string().trim().pipe(createBody.shape.name),
  email: z.string().trim().pipe(createBody.shape.email),
  roleIds: z
    .array(roleSelection)
    .pipe(createBody.shape.roleIds)
    .refine((ids) => new Set(ids).size === ids.length, 'Roles must be unique.'),
}) satisfies z.ZodType<ApiBody<'POST', '/users/create'>>

export const userUpdateFormSchema = api.bodySchema('PATCH', '/users/update/{id}').strip()

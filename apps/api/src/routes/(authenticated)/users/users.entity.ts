import { z } from 'zod/v4'
import { defineEntity } from '@southneuhof/sprindle/entity'
import { userCreateSchema, userSelectSchema, userUpdateSchema } from './schema'
import { users } from './users.table'

export const user = defineEntity('users', {
  table: users,
  schemas: {
    create: userCreateSchema,
    update: userUpdateSchema,
    select: userSelectSchema.extend({ image: z.string().nullable() }),
  },
})

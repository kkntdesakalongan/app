import { z } from 'zod/v4'

export const permissionSelectSchema = z.object({
  id: z.string(),
  permissionCode: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  active: z.boolean(),
  createdByUserId: z.string().nullable(),
  updatedByUserId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

import { z } from 'zod/v4'
import { storedAssetSchema } from '../../../schema'

export const userStatusCodeSchema = z.enum(['active', 'non_active', 'expired', 'expiring_soon'])
export type UserStatusCode = z.infer<typeof userStatusCodeSchema>

export const userSelectSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  emailVerified: z.boolean(),
  image: z.union([storedAssetSchema, z.string()]).nullable(),
  statusCode: userStatusCodeSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})

export const userCreateSchema = userSelectSchema.pick({ name: true, email: true, statusCode: true }).partial({ statusCode: true })
export const userUpdateSchema = userCreateSchema.omit({ email: true }).partial()

export const createUserSchema = z.object({
  name: z.string().trim().min(1).max(160),
  email: z.string().trim().email(),
  password: z.string().min(8).max(200),
  roleIds: z.array(z.string().trim().min(1)).min(1).superRefine((ids, context) => {
    if (new Set(ids).size !== ids.length) context.addIssue({ code: z.ZodIssueCode.custom, message: 'Roles must be unique.' })
  }),
})

export type CreateUserInput = z.input<typeof createUserSchema>

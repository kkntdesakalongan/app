import { z } from 'zod/v4'

const timestamps = { createdAt: z.iso.datetime(), updatedAt: z.iso.datetime() }

export const authUserSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.email(),
  emailVerified: z.boolean(),
  image: z.string().nullish(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export const authSessionSchema = z.object({
  session: z.object({
    id: z.string(),
    userId: z.string(),
    token: z.string(),
    expiresAt: z.iso.datetime(),
    ipAddress: z.string().nullish(),
    userAgent: z.string().nullish(),
    ...timestamps,
  }),
  user: authUserSchema,
}).nullable()

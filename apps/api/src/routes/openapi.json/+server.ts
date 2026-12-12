import { createHash } from 'node:crypto'
import { forScope, type ScopeView } from '@southneuhof/sprindle'
import type { FileRouteManifest } from '@southneuhof/sprindle/hono'
import { z } from 'zod/v4'
import { compileApiContract } from '../../openapi'

const { defineRoute } = forScope<ScopeView<{ manifest: FileRouteManifest }>>()
const documents = new WeakMap<FileRouteManifest, { body: string; etag: string }>()

export const GET = defineRoute({
  response: {
    schema: z.object({
      openapi: z.literal('3.1.0'),
      info: z.object({ title: z.string(), version: z.string() }),
      paths: z.record(z.string(), z.record(z.string(), z.unknown())),
      components: z.object({ schemas: z.record(z.string(), z.record(z.string(), z.unknown())) }),
    }),
    headers: { ETag: z.string(), 'Cache-Control': z.string() },
  },
  errors: { 304: z.void() },
  action: ({ c, context: { manifest } }): Response => {
    let document = documents.get(manifest)
    if (!document) {
      const body = JSON.stringify(compileApiContract(manifest))
      document = { body, etag: `"${createHash('sha256').update(body).digest('hex')}"` }
      documents.set(manifest, document)
    }
    const headers = {
      'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400',
      'Content-Type': 'application/json; charset=utf-8',
      ETag: document.etag,
    }
    const validators = c.req.header('If-None-Match')?.split(',')
    if (validators?.some((value) => {
      const tag = value.trim()
      return tag === '*' || tag.replace(/^W\//, '') === document.etag
    })) return new Response(null, { status: 304, headers })
    return new Response(document.body, { headers })
  },
})

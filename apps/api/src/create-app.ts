import { apiBasePath } from './base-path'
import { bodyLimit } from 'hono/body-limit'
import { compress } from 'hono/compress'
import { gisMaxUploadBytes } from '@kalongan/gis'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { consoleLogger, installSprindle, requestContext, sprindleNotFound, type FileRouteManifest } from '@southneuhof/sprindle/hono'
import { pgAdapter } from '@southneuhof/sprindle/pg'
import { getDb } from './db'
import { onError } from './unique-violation'
import { auditStamp } from './audit'
import { assetRequestContext } from './storage/assets'

export function createApp(manifest: FileRouteManifest) {
  return installSprindle(
    new Hono().basePath(apiBasePath)
      .onError(onError)
      .notFound(sprindleNotFound)
      .use('*', requestContext())
      .use('*', assetRequestContext())
      .use('*', cors({
        origin: (origin) => origin,
        allowHeaders: ['Content-Type', 'Authorization', 'Range'],
        allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        exposeHeaders: ['Set-Cookie', 'Content-Disposition', 'Content-Range', 'ETag', 'Accept-Ranges'],
        credentials: true,
        maxAge: 86400,
      }))
      .use('/gis-data/update/*', bodyLimit({ maxSize: gisMaxUploadBytes, onError: (c) => c.json({ error: 'gis_upload_too_large' }, 413) }))
      .use('/public/disaster-reports/create', bodyLimit({ maxSize: 7 * 1024 * 1024, onError: (c) => c.json({ error: 'report_too_large' }, 413) }))
      .use('/public/gis-data/:code', compress({ contentTypeFilter: (type) => type === 'application/geo+json' })),
    manifest,
    { adapter: pgAdapter(getDb), context: { manifest }, logger: consoleLogger, dataWrite: auditStamp() },
  )
}

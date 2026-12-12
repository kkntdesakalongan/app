#!/usr/bin/env node
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseEnv } from 'node:util'
import { fileURLToPath } from 'node:url'

export function databaseIdentity(value) {
  let url
  try { url = new URL(value) } catch { throw new Error('DATABASE_URL must be a PostgreSQL URL.') }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname) throw new Error('DATABASE_URL must be a PostgreSQL URL.')
  const targetOverrides = new Set(['host', 'hostaddr', 'port', 'database', 'dbname', 'service'])
  if ([...url.searchParams.keys()].some(key => targetOverrides.has(key.toLowerCase()))) throw new Error('DATABASE_URL query parameters cannot override the declared test target.')
  const database = decodeURIComponent(url.pathname.slice(1))
  if (!database || database.includes('/')) throw new Error('DATABASE_URL must name one database.')
  const hostname = url.hostname.toLowerCase()
  const comparisonHost = ['localhost', '127.0.0.1', '[::1]'].includes(hostname) ? 'loopback' : hostname
  return { hostname, port: url.port || '5432', database, key: `${comparisonHost}:${url.port || '5432'}/${database}` }
}

export function assertTestTarget({ cwd = process.cwd(), env = process.env } = {}) {
  const path = resolve(cwd, '.env.test')
  if (!existsSync(path)) throw new Error('API tests require .env.test; copy .env.test.example and configure an isolated test database.')
  const configuration = parseEnv(readFileSync(path, 'utf8'))
  for (const key of ['DATABASE_URL', 'CARTA_DATABASE_PURPOSE', 'CARTA_TEST_DATABASE_NAME']) {
    if (!configuration[key]?.trim()) throw new Error(`.env.test must explicitly declare ${key}.`)
    // Node gives inherited environment precedence over --env-file values.
    if (env[key] !== configuration[key]) throw new Error(`The effective ${key} differs from .env.test. Remove the inherited override or set it to the intended test value.`)
  }
  if (configuration.CARTA_DATABASE_PURPOSE !== 'test') throw new Error('CARTA_DATABASE_PURPOSE must be test.')
  const target = databaseIdentity(configuration.DATABASE_URL)
  if (target.database !== configuration.CARTA_TEST_DATABASE_NAME || ['postgres', 'template0', 'template1'].includes(target.database)) {
    throw new Error('The test database must match CARTA_TEST_DATABASE_NAME and must not be a PostgreSQL administrative database.')
  }
  const developmentPath = resolve(cwd, '.env')
  if (existsSync(developmentPath)) {
    const development = parseEnv(readFileSync(developmentPath, 'utf8')).DATABASE_URL
    if (development && databaseIdentity(development).key === target.key) throw new Error('The API test target must be distinct from the development database in .env.')
  }
  return { purpose: 'test', hostname: target.hostname, port: target.port, database: target.database }
}

export function checkE2eTarget({ apiRoot = process.cwd(), env = process.env } = {}) {
  const e2ePath = resolve(apiRoot, '.env.e2e')
  if (!existsSync(e2ePath)) throw new Error('apps/api/.env.e2e is missing. Run pnpm setup:local, then edit the file.')
  const developmentPath = resolve(apiRoot, '.env')
  const development = existsSync(developmentPath) ? parseEnv(readFileSync(developmentPath, 'utf8')) : {}
  const overrides = parseEnv(readFileSync(e2ePath, 'utf8'))
  for (const key of ['DATABASE_URL', 'CARTA_DATABASE_PURPOSE', 'CARTA_E2E_DATABASE_NAME', 'S3_BUCKET']) {
    if (!overrides[key]?.trim()) throw new Error(`apps/api/.env.e2e must explicitly declare ${key}.`)
    if (env[key] !== undefined && env[key] !== overrides[key]) {
      throw new Error(`The effective ${key} differs from apps/api/.env.e2e. Remove the inherited override.`)
    }
  }
  if (overrides.CARTA_DATABASE_PURPOSE !== 'e2e') throw new Error('CARTA_DATABASE_PURPOSE must be e2e for the E2E target.')
  const target = databaseIdentity(overrides.DATABASE_URL)
  if (target.database !== overrides.CARTA_E2E_DATABASE_NAME || ['postgres', 'template0', 'template1'].includes(target.database)) {
    throw new Error('The E2E database must match CARTA_E2E_DATABASE_NAME and must not be a PostgreSQL administrative database.')
  }
  if (development.DATABASE_URL && databaseIdentity(development.DATABASE_URL).key === target.key) {
    throw new Error('The E2E target must be distinct from the development database in .env.')
  }
  return { target, bucket: overrides.S3_BUCKET, configuration: { ...development, ...overrides } }
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help')) {
    console.log('Usage: node --env-file-if-exists=.env --env-file=.env.test --import tsx scripts/test-target.mjs [--reset | --seed]\n       node --env-file-if-exists=.env --env-file=.env.e2e scripts/test-target.mjs --e2e\nChecks the test or E2E database target before a write.')
  } else {
    try {
      const args = process.argv.slice(2)
      if (args.length === 1 && args[0] === '--e2e') {
        const { target: { hostname, port, database } } = checkE2eTarget()
        console.log(JSON.stringify({ status: 'VALID', scope: 'e2e-configuration', hostname, port, database }))
      } else {
        const target = assertTestTarget()
        console.log(JSON.stringify({ status: 'VALID', scope: 'test-configuration', ...target }))
      }
      if (args.length === 1 && args[0] === '--reset') {
        const { resetDatabase } = await import('./reset-db.ts')
        await resetDatabase()
      } else if (args.length === 1 && args[0] === '--seed') {
        const { seedDatabase } = await import('./seed.ts')
        const { closeDb } = await import('../src/db.ts')
        try {
          await seedDatabase()
        } finally {
          await closeDb()
        }
      } else if (args.length && !(args.length === 1 && args[0] === '--e2e')) throw new Error('Use --reset, --seed, or --e2e.')
    } catch (error) {
      console.error(`test-target: ${error.message}`)
      process.exitCode = 1
    }
  }
}

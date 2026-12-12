import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'
import { hashPassword } from 'better-auth/crypto'
import { eq } from 'drizzle-orm'
import { app } from '../../app'
import { closeDb, getDb } from '../../db'
import { users } from '../(authenticated)/users/users.table'
import { accounts, sessions } from './auth.table'
import { authSessionSchema } from './schema'

function id(prefix: string) {
  return `auth-route-test-${prefix}-${crypto.randomUUID()}`
}

async function credentialUser(statusCode: 'active' | 'non_active') {
  const db = getDb()
  const userId = id(statusCode)
  const email = `${userId}@example.invalid`
  await db.insert(users).values({ id: userId, name: 'Auth Test User', email, statusCode })
  await db.insert(accounts).values({
    id: id('account'),
    accountId: userId,
    providerId: 'credential',
    userId,
    password: await hashPassword('test-password'),
  })
  return { userId, email }
}

describe('authentication session admission', () => {
  afterAll(() => closeDb())

  it('loads the generated source manifest before the application', () => {
    const script = `
      const { manifest } = await import('./.sprindle/routes.ts')
      const { createApp } = await import('./src/create-app.ts')
      const { closeDb } = await import('./src/db.ts')
      try {
        const root = manifest.flatMap(({ scopes }) => scopes).find(({ config }) => config.identity)
        const request = new Request('http://localhost/api/auth/get-session')
        const identity = await root.config.identity({ c: { req: { raw: request } } })
        const response = await createApp(manifest).request(request)
        process.stdout.write(JSON.stringify({ identity, status: response.status, session: await response.json() }))
      } finally {
        await closeDb()
      }
    `
    const child = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '--eval', script], {
      cwd: fileURLToPath(new URL('../../..', import.meta.url)),
      encoding: 'utf8',
      timeout: 10_000,
    })
    expect(child.status, child.error?.message ?? child.stderr).toBe(0)
    expect(JSON.parse(child.stdout)).toEqual({ identity: null, status: 200, session: null })
  })

  it('creates sessions for active credentials and rejects inactive credentials', async () => {
    const active = await credentialUser('active')
    const inactive = await credentialUser('non_active')
    const origin = 'http://frontend.example:4173'
    const signIn = (email: string) => app.request('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({ email, password: 'test-password' }),
    })

    const activeResponse = await signIn(active.email)
    expect(activeResponse.status).toBe(200)
    expect(activeResponse.headers.get('Access-Control-Allow-Origin')).toBe(origin)
    expect((await getDb().select({ id: sessions.id }).from(sessions).where(eq(sessions.userId, active.userId)))).toHaveLength(1)

    const inactiveResponse = await signIn(inactive.email)
    expect(inactiveResponse.status).toBe(401)
    expect(await inactiveResponse.json()).toMatchObject({ error: 'FAILED_TO_CREATE_SESSION' })
    expect(await getDb().select({ id: sessions.id }).from(sessions).where(eq(sessions.userId, inactive.userId))).toHaveLength(0)
  })

  it('rejects replay of a warm session after sign-out', async () => {
    const user = await credentialUser('active')
    const origin = new URL(process.env.BETTER_AUTH_URL!).origin
    const signedIn = await app.request(new URL('/api/auth/sign-in/email', origin), {
      method: 'POST',
      headers: { Origin: origin },
      body: new URLSearchParams({ email: user.email, password: 'test-password' }),
    })
    expect(signedIn.status).toBe(200)
    const cookie = signedIn.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ')
    const headers = { Cookie: cookie }
    const session = await app.request('/api/auth/get-session', { headers })
    expect(session.status).toBe(200)
    expect(authSessionSchema.parse(await session.json())?.user.id).toBe(user.userId)
    expect((await app.request('/me', { headers })).status).toBe(200)
    const signedOut = await app.request('/api/auth/sign-out', {
      method: 'POST',
      headers: { ...headers, 'Content-Length': '0' },
      body: new Uint8Array(),
    })
    expect(signedOut.status).toBe(200)
    expect((await app.request('/files/object', { headers })).status).toBe(401)
  })
})

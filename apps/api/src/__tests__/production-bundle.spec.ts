import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

test('plain Node serves health without a database URL and shares the request asset module', () => {
  const root = fileURLToPath(new URL('../..', import.meta.url))
  const fixture = mkdtempSync(join(tmpdir(), 'carta-api-bundle-'))
  try {
    cpSync(join(root, 'dist'), join(fixture, 'dist'), { recursive: true })
    const script = `
const databaseUrl = process.env.DATABASE_URL
delete process.env.DATABASE_URL
const m = await import('./dist/application.mjs')
m.app.get('/asset-proof', (c) => c.json(m.storedAsset('uploads/file.pdf')))
const response = await m.app.request('/health')
process.env.DATABASE_URL = databaseUrl
const session = await m.app.request('/api/auth/get-session')
const asset = m.runWithAssetRequestUrl('https://api.example.test/request', () => m.storedAsset('uploads/file.pdf'))
const routeAsset = await m.app.request('https://route.example.test/asset-proof')
process.stdout.write(JSON.stringify({
  defaultApp: m.app === m.default,
  route: m.routeManifest.find(({ httpPath }) => httpPath === '/health')?.httpPath,
  status: response.status,
  body: await response.json(),
  sessionStatus: session.status,
  session: await session.json(),
  url: asset.url,
  routeAssetUrl: (await routeAsset.json()).url,
}))
`
    const environment = { ...process.env }
    delete environment.NODE_OPTIONS
    const child = spawnSync(process.execPath, ['--input-type=module', '--eval', script], { cwd: fixture, env: environment, encoding: 'utf8' })
    expect(child.status, child.stderr).toBe(0)
    expect(child.stderr).toBe('')
    expect(JSON.parse(child.stdout)).toEqual({
      defaultApp: true,
      route: '/health',
      status: 200,
      body: { ok: true },
      sessionStatus: 200,
      session: null,
      url: 'https://api.example.test/files/object?key=uploads%2Ffile.pdf',
      routeAssetUrl: 'https://route.example.test/files/object?key=uploads%2Ffile.pdf',
    })
  } finally {
    rmSync(fixture, { recursive: true, force: true })
  }
})

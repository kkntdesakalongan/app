import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { isExpectedAnonymousMeConsoleError, readConfig } from './verify-ui.mjs'
import { isApiBuildFresh } from './verify-ui-servers.mjs'

const exec = promisify(execFile)

test('defaults to desktop light and accepts an explicit mobile viewport', () => {
  const args = ['--routes', 'login=/auth/login']
  const config = readConfig(args)
  assert.deepEqual(config.routes[0].viewports, ['desktop'])
  assert.deepEqual(config.routes[0].themes, ['light'])
  assert.deepEqual(config.viewportSizes.desktop, { width: 1440, height: 900 })
  assert.deepEqual(readConfig([...args, '--viewports', 'mobile']).routes[0].viewports, ['mobile'])
})

test('accepts a theme name or list and a click selector or ordered list', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'verify-ui-config-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  writeFileSync(join(cwd, 'config.json'), JSON.stringify({ routes: [
    { name: 'single', path: '/', themes: 'dark', click: '#open' },
    { name: 'multiple', path: '/', themes: ['light', 'dark'], click: ['#open', '#details'] },
  ] }))
  const { routes } = readConfig(['--config', 'config.json', '--routes', 'single=/,multiple=/'], cwd)
  assert.deepEqual(routes.map(({ themes }) => themes), [['dark'], ['light', 'dark']])
  assert.deepEqual(routes.map(({ click }) => click), [['#open'], ['#open', '#details']])
})

test('requires a workflow script to skip captures even when the config has routes', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'verify-ui-config-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const args = ['--config', 'config.json', '--skip-captures']
  writeFileSync(join(cwd, 'config.json'), JSON.stringify({ routes: [{ name: 'plain', path: '/' }] }))
  assert.throws(() => readConfig(args, cwd), { message: 'Use --skip-captures only with a workflow script.' })
  const config = readConfig([...args, '--script', 'workflow.mjs'], cwd)
  assert.equal(config.skipCaptures, true)
  assert.equal(config.script, join(cwd, 'workflow.mjs'))
})

test('filters the browser error for anonymous /me HTTP 401 only', () => {
  const error = 'Failed to load resource: the server responded with a status of 401 (Unauthorized)'
  assert.ok(isExpectedAnonymousMeConsoleError(error, 'http://localhost/me', true))
  assert.ok(!isExpectedAnonymousMeConsoleError(error, 'http://localhost/me', false))
  assert.ok(!isExpectedAnonymousMeConsoleError(error, 'http://localhost/users', true))
  assert.ok(!isExpectedAnonymousMeConsoleError('Application error 401', 'http://localhost/me', true))
})

async function listen(server, port = 0) {
  server.listen(port, '127.0.0.1')
  await once(server, 'listening')
  return server.address().port
}

async function runUi(t, config, serve) {
  const cwd = mkdtempSync(join(tmpdir(), 'verify-ui-'))
  const server = createServer(serve)
  t.after(() => { server.close(); rmSync(cwd, { recursive: true, force: true }) })
  const webUrl = `http://127.0.0.1:${await listen(server)}`
  const configPath = join(cwd, 'config.json')
  writeFileSync(configPath, JSON.stringify({ webUrl, apiUrl: webUrl, outDir: 'out', ...config }))
  const run = async (...args) => {
    const { stdout } = await exec(process.execPath, [
      fileURLToPath(new URL('./verify-ui.mjs', import.meta.url)), '--config', configPath, ...args,
    ], { timeout: 15_000 }).catch((error) => { if (error.code !== 1 || !error.stdout) throw error; return error })
    const summary = JSON.parse(stdout)
    if (summary.errors.some((error) => error.includes("Executable doesn't exist at"))) {
      t.skip('Playwright Chromium is not installed.')
      return
    }
    return summary
  }
  return { cwd, webUrl, run }
}

test('reports fatal errors during navigation and locator waits within five seconds', async (t) => {
  const { webUrl, run } = await runUi(t, { timeout: 10_000, routes: [
    { name: 'load', path: '/load', waitFor: 'Ready' },
    { name: 'mount', path: '/mount', waitFor: 'Ready' },
  ] }, (request, response) => {
    response.setHeader('Content-Type', 'text/html')
    if (request.url === '/load') response.end('<script src="/broken.js"></script>')
    else if (request.url === '/broken.js') response.writeHead(500).end()
    else if (request.url === '/mount') response.end('<script>setTimeout(() => { throw new Error("Mount failed") }, 700)</script>')
    else response.end('Ready')
  })
  const start = performance.now()
  const summary = await run()
  if (!summary) return
  assert.ok(performance.now() - start < 5_000)
  assert.equal(summary.failures, 2)
  assert.ok(summary.failedCaptures[0].error.includes(`HTTP 500: ${webUrl}/broken.js`))
  assert.equal(summary.failedCaptures[1].error, 'pageerror: Mount failed')
})

test('reports HTTP 4xx diagnostics for failed captures and workflows', async (t) => {
  const { cwd, webUrl, run } = await runUi(t, { script: 'workflow.mjs', routes: [
    { name: 'ready', path: '/ready', waitFor: 'Ready' },
    { name: 'other', path: '/ready', waitFor: 'Ready' },
    { name: 'forbidden', path: '/forbidden', waitFor: 'Never' },
  ] }, (request, response) => {
    if (request.url === '/capture-error') response.writeHead(403).end()
    else if (request.url === '/api/auth/sign-in') response.writeHead(404).end()
    else if (request.url === '/me') response.writeHead(401).end()
    else if (request.url === '/forbidden') response.writeHead(200, { 'Content-Type': 'text/html' }).end('<p>Loading</p><script>fetch("/capture-error")</script>')
    else if (request.url === '/ready') response.writeHead(200, { 'Content-Type': 'text/html' }).end('<p>Ready</p>')
    else response.end('Ready')
  })
  writeFileSync(join(cwd, 'workflow.mjs'), `
    export default async ({ browser, webUrl }) => {
      const page = await browser.newPage()
      await page.goto(webUrl)
      await page.evaluate(() => Promise.all([fetch('/me'), fetch('/api/auth/sign-in')]).then(() => {}))
    }
  `)
  const passing = await run('--routes', 'ready=/ready')
  if (!passing) return
  assert.equal(passing.ok, true)
  assert.equal(passing.workflow, true)
  assert.equal(passing.browserErrors, undefined)
  writeFileSync(join(cwd, 'fail.mjs'), `
    import workflow from './workflow.mjs'
    export default async (options) => {
      await workflow(options)
      throw new Error('Workflow failed')
    }
  `)
  const failing = await run('--script', join(cwd, 'fail.mjs'))
  assert.deepEqual(failing.errors, ['Workflow failed'])
  assert.equal(failing.workflow, false)
  assert.ok(failing.browserErrors.includes(`HTTP 404: ${webUrl}/api/auth/sign-in`))
  assert.equal(failing.contactSheet, join(cwd, 'out/contact-sheet.png'))
  assert.equal(failing.failures, 1)
  assert.equal(failing.failedCaptures[0].route, 'forbidden')
  assert.ok(failing.failedCaptures[0].error.includes(`HTTP 403: ${webUrl}/capture-error`))
})

test('rebuilds the API when a build input is newer than the server', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'verify-ui-build-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  for (const file of [
    'apps/api/src/routes/route.ts', 'apps/api/package.json', 'apps/api/scripts/build-production.ts',
    'packages/kalongan-gis/src/index.ts', 'packages/kalongan-gis/package.json',
    'packages/sprindle/src/index.ts', 'packages/sprindle/dist/index.mjs', 'packages/sprindle/package.json',
    'apps/api/dist/server.mjs',
  ]) {
    const path = join(cwd, file)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, '')
  }
  const newer = new Date(Date.now() + 10_000)
  utimesSync(join(cwd, 'apps/api/dist/server.mjs'), newer, newer)
  assert.equal(isApiBuildFresh(cwd), true)
  const newest = new Date(Date.now() + 20_000)
  for (const file of ['apps/api/src/routes/route.ts', 'packages/kalongan-gis/src/index.ts']) {
    const path = join(cwd, file)
    utimesSync(path, newest, newest)
    assert.equal(isApiBuildFresh(cwd), false)
    utimesSync(path, newer, newer)
  }
})

test('captures the settled click result and makes a contact sheet from clean pages', async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'verify-ui-capture-'))
  const brokenImage = 'data:image/png;base64,AAAA'
  const server = createServer((request, response) => {
    if (request.url === '/changed') {
      setTimeout(() => response.end('Loaded'), 450)
      return
    }
    response.setHeader('Content-Type', 'text/html')
    if (request.url === '/interactive') response.end(`
      <style>body { margin: 0; }</style>
      <button id="open" onclick="document.querySelector('#load').hidden = false">Open</button>
      <button id="load" hidden onclick="fetch('/changed').then(() => document.body.style.minHeight = '1050px')">Load</button>
    `)
    else response.end(`<img src="${brokenImage}" ${request.url === '/broken' ? '' : 'hidden'}><img src="${brokenImage}" width="0" height="0">`)
  })
  t.after(() => { server.close(); rmSync(cwd, { recursive: true, force: true }) })
  const webUrl = `http://127.0.0.1:${await listen(server)}`
  const configPath = join(cwd, 'config.json')
  writeFileSync(configPath, JSON.stringify({ webUrl, outDir: 'out', routes: [
    { name: 'interactive', path: '/interactive', selector: '#open', click: ['#open', '#load'] },
    { name: 'plain', path: '/plain' },
    { name: 'broken', path: '/broken' },
  ] }))
  const { stdout } = await exec(process.execPath, [fileURLToPath(new URL('./verify-ui.mjs', import.meta.url)), '--config', configPath], { timeout: 20_000 })
    .catch((error) => { assert.equal(error.code, 1); return error })
  const summary = JSON.parse(stdout)
  const report = JSON.parse(readFileSync(summary.report, 'utf8'))
  if (report.errors.some((error) => error.includes("Executable doesn't exist at"))) {
    t.skip('Playwright Chromium is not installed.')
    return
  }
  assert.deepEqual(report.errors, [])
  assert.equal(summary.failures, 1)
  assert.deepEqual(report.captures.map(({ theme, ok }) => [theme, ok]), [['light', true], ['light', true], ['light', false]])
  assert.deepEqual(summary.failedCaptures, [
    { route: 'broken', viewport: 'desktop', theme: 'light', error: `Broken images: ${brokenImage}` },
  ])
  const dimensions = (path) => {
    const png = readFileSync(path)
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a')
    return [png.readUInt32BE(16), png.readUInt32BE(20)]
  }
  assert.deepEqual(dimensions(join(cwd, 'out/interactive-desktop-light.png')), [1440, 1050])
  const sheet = join(cwd, 'out/contact-sheet.png')
  assert.equal(summary.contactSheet, sheet)
  assert.equal(report.contactSheet, sheet)
  const [sheetWidth, sheetHeight] = dimensions(sheet)
  assert.equal(sheetWidth, 1440)
  assert.ok(sheetHeight > 500 && sheetHeight < 900)
})

test('runs the workflow with reduced motion and skips the configured captures', async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'verify-ui-workflow-'))
  const requests = []
  const server = createServer((request, response) => {
    requests.push(request.url)
    response.end('Ready')
  })
  t.after(() => { server.close(); rmSync(cwd, { recursive: true, force: true }) })
  const webUrl = `http://127.0.0.1:${await listen(server)}`
  const configPath = join(cwd, 'config.json')
  const scriptPath = join(cwd, 'workflow.mjs')
  writeFileSync(configPath, JSON.stringify({ webUrl, outDir: 'out', routes: [
    { name: 'capture', path: '/capture', viewports: ['desktop', 'mobile'] },
  ] }))
  writeFileSync(scriptPath, `
    import assert from 'node:assert/strict'
    export default async ({ newContext }) => {
      const page = await (await newContext()).newPage()
      await page.goto('/workflow')
      assert.equal(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true)
    }
  `)
  const { stdout } = await exec(process.execPath, [
    fileURLToPath(new URL('./verify-ui.mjs', import.meta.url)), '--config', configPath, '--skip-captures', '--script', scriptPath,
  ], { timeout: 20_000 }).catch((error) => { assert.equal(error.code, 1); if (!error.stdout) throw error; return error })
  const summary = JSON.parse(stdout)
  if (summary.errors.some((error) => error.includes("Executable doesn't exist at"))) {
    t.skip('Playwright Chromium is not installed.')
    return
  }
  assert.deepEqual(summary.errors, [])
  assert.equal(summary.workflow, true)
  assert.equal(summary.captures, 0)
  assert.ok(!Object.hasOwn(summary, 'failedCaptures'))
  assert.ok(!requests.includes('/capture'))
  assert.deepEqual(readdirSync(join(cwd, 'out')), ['report.json'])
})

test('reports browser errors from closed pages when a workflow fails', async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'verify-ui-workflow-errors-'))
  const server = createServer((_, response) => response.end('Ready'))
  t.after(() => { server.close(); rmSync(cwd, { recursive: true, force: true }) })
  const webUrl = `http://127.0.0.1:${await listen(server)}`
  const scriptPath = join(cwd, 'workflow.mjs')
  writeFileSync(scriptPath, `
    export default async ({ browser, newContext }) => {
      const context = await newContext()
      const first = await context.newPage()
      await first.setContent('<script>throw new Error("Form mount failed")</script>')
      await context.close()
      const second = await browser.newPage()
      await second.setContent('<script>console.error("Form render failed")</script>')
      await second.close()
      throw new Error('Workflow failed')
    }
  `)
  const { stdout } = await exec(process.execPath, [
    fileURLToPath(new URL('./verify-ui.mjs', import.meta.url)), '--web-url', webUrl,
    '--skip-captures', '--script', scriptPath, '--out', join(cwd, 'out'),
  ], { timeout: 20_000 }).catch((error) => { assert.equal(error.code, 1); if (!error.stdout) throw error; return error })
  const summary = JSON.parse(stdout)
  if (summary.errors.some((error) => error.includes("Executable doesn't exist at"))) {
    t.skip('Playwright Chromium is not installed.')
    return
  }
  assert.equal(summary.ok, false)
  assert.equal(summary.workflow, false)
  assert.deepEqual(summary.errors, ['Workflow failed'])
  assert.deepEqual(summary.browserErrors, ['pageerror: Form mount failed', 'console.error: Form render failed'])
})

test('reuses the healthy API and releases the owned web port after an unhandled rejection', async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'verify-ui-'))
  const put = (name, contents) => {
    const path = join(cwd, name)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, contents)
  }
  const api = createServer((_, response) => response.end('existing API'))
  const probe = createServer()
  t.after(() => { api.close(); probe.close(); rmSync(cwd, { recursive: true, force: true }) })
  const apiPort = await listen(api)
  const webPort = await listen(probe)
  await new Promise((done) => probe.close(done))
  mkdirSync(join(cwd, 'scripts'))
  for (const script of ['verify-ui.mjs', 'verify-ui-servers.mjs']) {
    copyFileSync(new URL(script, import.meta.url), join(cwd, 'scripts', script))
  }
  put('apps/web/node_modules/@playwright/test/index.js', 'exports.chromium = { launch: async () => ({ on() {}, close() {} }) }')
  put('apps/web/node_modules/vite/bin/vite.js', `
    const { createServer } = require('node:http')
    createServer((_, res) => res.end('owned web')).listen(Number(process.env.WEB_PORT), '127.0.0.1')
    setTimeout(() => process.exit(), 5000)
  `)
  put('workflow.mjs', `
    export default async ({ webUrl, apiUrl }) => {
      if (await (await fetch(webUrl)).text() !== 'owned web') throw new Error('Wrong web server.')
      if (await (await fetch(apiUrl)).text() !== 'existing API') throw new Error('Wrong API server.')
      void Promise.reject(new Error('Unhandled workflow failure'))
      await new Promise(() => {})
    }
  `)
  const webUrl = `http://127.0.0.1:${webPort}`
  const apiUrl = `http://127.0.0.1:${apiPort}`
  await assert.rejects(exec(process.execPath, [
    'scripts/verify-ui.mjs', '--start-servers', '--web-url', webUrl, '--api-url', apiUrl,
    '--script', 'workflow.mjs', '--out', 'out',
  ], { cwd, timeout: 4000 }), { code: 1 })
  const report = JSON.parse(readFileSync(join(cwd, 'out/report.json'), 'utf8'))
  assert.deepEqual(report.errors, ['Unhandled workflow failure'])
  await listen(probe, webPort)
  assert.equal(await (await fetch(apiUrl)).text(), 'existing API')
})

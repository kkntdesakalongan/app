import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { setImmediate as immediate, setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs, parseEnv } from 'node:util'
import { ownServers } from './verify-ui-servers.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const api = resolve(root, 'apps/api')
const web = resolve(root, 'apps/web')
const sizes = { desktop: { width: 1440, height: 900 }, mobile: { width: 375, height: 812 } }
const themes = ['light', 'dark']
const options = Object.fromEntries([
  ...'config routes script out web-url api-url login timeout concurrency viewports'.split(' ').map((name) => [name, { type: 'string' }]),
  ...['start-servers', 'preview', 'skip-captures', 'help'].map((name) => [name, { type: 'boolean' }]),
])
const message = (error) => error instanceof Error ? error.message : String(error)
const asList = (value) => typeof value === 'string' ? [value] : value

function readEnv(dir) {
  const path = resolve(dir, '.env')
  return existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {}
}

export function readConfig(args, cwd = process.cwd()) {
  const { values } = parseArgs({ args, options })
  if (values.help) return { help: true }
  const path = values.config && resolve(cwd, values.config)
  const file = path ? JSON.parse(readFileSync(path, 'utf8')) : {}
  const [apiEnv, webEnv] = [api, web].map(readEnv)
  const webAddress = values['web-url'] ?? file.webUrl
  const webUrl = new URL(webAddress ?? `http://127.0.0.1:${process.env.WEB_PORT ?? webEnv.WEB_PORT ?? 5181}`)
  const apiUrl = new URL(values['api-url'] ?? file.apiUrl ?? process.env.VITE_API_URL ?? webEnv.VITE_API_URL ?? `http://127.0.0.1:${apiEnv.API_PORT ?? 5180}`)
  if ([webUrl, apiUrl].some((url) => !['http:', 'https:'].includes(url.protocol) || url.username || url.password)) throw new Error('Use HTTP URLs without credentials.')
  const timeout = Number(values.timeout ?? file.timeout ?? 30_000)
  const concurrency = Number(values.concurrency ?? file.concurrency ?? 4)
  if (![timeout, concurrency].every((n) => Number.isSafeInteger(n) && n > 0) || timeout > 2_147_483_647) throw new Error('Use positive integers for --timeout and --concurrency.')
  const [, email, password] = values.login?.match(/^([^:]+):(.*)$/s) ?? []
  const login = values.login === undefined ? file.login : { email, password }
  const configured = file.routes ?? []
  const input = values.routes?.split(',').map((entry) => {
    const [, name, path] = entry.match(/^([^=]+)=(.+)$/) ?? []
    return { ...configured.find((route) => route.name === name), name, path }
  }) ?? configured
  const viewportList = Array.isArray(file.viewports)
  const defaultViewports = values.viewports?.split(',') ?? (viewportList ? file.viewports : ['desktop'])
  const viewportSizes = viewportList ? sizes : { ...sizes, ...file.viewports }
  const routes = input.map((route) => {
    if (typeof route.name !== 'string' || !/^[a-z\d][a-z\d_-]*$/i.test(route.name) || !route.path?.trim()) throw new Error('Each route needs a file-safe name and a path.')
    const url = new URL(route.path, webUrl)
    if (url.origin !== webUrl.origin || url.username || url.password) throw new Error(`Route ${route.name} must use the web origin.`)
    const credentials = route.auth === false ? undefined : route.auth === true ? login ?? {} : route.auth ?? login
    const viewports = [...new Set(route.viewports ?? defaultViewports)]
    const colorModes = asList(route.themes ?? file.themes ?? ['light'])
    const click = asList(route.click ?? [])
    if (!viewports.length || viewports.some((name) => !Object.hasOwn(sizes, name))) throw new Error('Use desktop or mobile viewports.')
    if (!Array.isArray(colorModes) || !colorModes.length || colorModes.some((theme) => !themes.includes(theme))) throw new Error('Use light or dark themes.')
    if (!Array.isArray(click) || click.some((selector) => typeof selector !== 'string' || !selector.trim())) throw new Error(`Route ${route.name} needs nonempty click selectors.`)
    if (route.waitTimeout !== undefined && (!Number.isSafeInteger(route.waitTimeout) || route.waitTimeout <= 0 || route.waitTimeout > 2_147_483_647)) throw new Error(`Use an integer from 1 to 2147483647 for waitTimeout on route ${route.name}.`)
    return { ...route, url: url.href, credentials, viewports, themes: [...new Set(colorModes)], click }
  })
  if (new Set(routes.map(({ name }) => name.toLowerCase())).size !== routes.length) throw new Error('Route names must be unique.')
  const base = path ? dirname(path) : cwd
  const script = values.script ? resolve(cwd, values.script) : file.script && resolve(base, file.script)
  const skipCaptures = Boolean(values['skip-captures'] ?? file.skipCaptures ?? false)
  const outDir = values.out ? resolve(cwd, values.out) : file.outDir ? resolve(base, file.outDir) : resolve(cwd, '.local/verification/verify-ui')
  if (skipCaptures && !script) throw new Error('Use --skip-captures only with a workflow script.')
  if (!routes.length && !script) throw new Error('Give at least one route or a workflow script.')
  const start = values['start-servers'] ?? file.startServers ?? !webAddress
  return { webUrl, apiUrl, routes, script, skipCaptures, timeout, concurrency, viewportSizes, login, outDir, start, preview: values.preview ?? file.preview }
}

export function isExpectedAnonymousMeConsoleError(text, url, anonymousMe401) {
  return anonymousMe401 && /Failed to load resource: .*status of 401\b/.test(text) && URL.parse(url)?.pathname === '/me'
}

function browserHelpers(browser, { apiUrl, webUrl, timeout, login }) {
  const pages = new WeakMap()
  const workflowBrowserErrors = []
  const workflowClientErrors = []
  const contactSheetContexts = new WeakSet()
  const sessions = new Map()
  const authenticated = new WeakSet()
  const me = new URL('/me', apiUrl).href
  browser.on('context', (context) => context.on('page', (page) => {
    if (contactSheetContexts.has(context)) return
    const errors = []
    const clientErrors = []
    const state = { errors, clientErrors, onFatal: undefined }
    pages.set(page, state)
    const record = (error) => {
      errors.push(error)
      workflowBrowserErrors.push(error)
      state.onFatal?.(new Error(errors.join('\n')))
    }
    page.on('pageerror', (error) => record(`pageerror: ${error.message}`))
    page.on('console', (entry) => {
      if (entry.type() !== 'error') return
      const text = entry.text()
      const url = entry.location().url
      if (isExpectedAnonymousMeConsoleError(text, url, url === me && !authenticated.has(context))) return
      record(`console.error: ${text}`)
    })
    page.on('response', (response) => {
      const status = response.status()
      const url = response.url()
      if (status >= 500) record(`HTTP ${status}: ${url}`)
      else if (status >= 400 && !(status === 401 && url === me && !authenticated.has(context))) {
        const diagnostic = `HTTP ${status}: ${url}`
        clientErrors.push(diagnostic)
        workflowClientErrors.push(diagnostic)
      }
    })
  }))
  async function newContext(options = {}) {
    const context = await browser.newContext({ baseURL: webUrl.href, viewport: sizes.desktop, reducedMotion: 'reduce', ...options })
    context.setDefaultTimeout(timeout)
    return context
  }
  async function signIn(data) {
    const context = await newContext()
    authenticated.add(context)
    const response = await context.request.post(new URL('/api/auth/sign-in/email', apiUrl).href, {
      data, headers: { Origin: webUrl.origin }, maxRedirects: 0, timeout,
    })
    if (!response.ok() || !(await response.json()).user) throw new Error(`Sign-in failed (HTTP ${response.status()}).`)
    await response.dispose()
    return context
  }
  function loginContext({ email, password } = login ?? {}) {
    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) throw new Error('Login requires an email and a password.')
    const key = JSON.stringify([email, password])
    if (!sessions.has(key)) sessions.set(key, signIn({ email, password }))
    return sessions.get(key)
  }
  async function assertPageClean(page) {
    const { overflow, brokenImages } = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
      brokenImages: Array.from(document.images)
        .filter((img) => {
          if (!img.complete || img.naturalWidth !== 0 || !img.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false
          const { width, height } = img.getBoundingClientRect()
          return width > 0 && height > 0
        })
        .map((img) => img.currentSrc || img.getAttribute('src') || '(no source)'),
    }))
    const errors = [...(pages.get(page)?.errors ?? [])]
    if (overflow) errors.push('Horizontal page overflow.')
    if (brokenImages.length) errors.push(`Broken images: ${brokenImages.join(', ')}`)
    if (errors.length) throw new Error(errors.join('\n'))
  }
  return { newContext, loginContext, assertPageClean, authenticated, pages, workflowBrowserErrors, workflowClientErrors, contactSheetContexts }
}

async function navigate(page, url, { webUrl, apiUrl, timeout }, signal) {
  const origins = [webUrl.origin, apiUrl.origin]
  const pending = new Set()
  const navigationStart = Date.now()
  let quietSince = navigationStart
  page.on('request', (request) => { if (origins.includes(new URL(request.url()).origin)) pending.add(request) })
  const finish = (request) => { if (pending.delete(request)) quietSince = Date.now() }
  page.on('requestfinished', finish).on('requestfailed', finish)
  const response = await page.goto(url, { waitUntil: 'domcontentloaded' })
  if (response?.status() >= 400) throw new Error(`Navigation failed (HTTP ${response.status()}).`)
  async function settle(start = Date.now()) {
    quietSince = Math.max(start, quietSince)
    while (pending.size || Date.now() - quietSince < 150) {
      if (page.isClosed() || Date.now() - start >= timeout) throw new Error('Local requests did not settle.')
      await delay(50, undefined, { signal })
    }
  }
  await settle(navigationStart)
  return settle
}

async function captureRoutes(config, helpers, captures, signal) {
  const queue = config.routes.flatMap((route) => route.viewports.flatMap((viewport) =>
    route.themes.map((theme) => ({ route, result: { route: route.name, viewport, theme } }))))
  captures.push(...queue.map(({ result }) => result))
  const contexts = new Map()
  async function openContext(credentials, viewport, theme) {
    const session = credentials && await helpers.loginContext(credentials)
    const context = await helpers.newContext({ storageState: await session?.storageState(), colorScheme: theme, viewport: config.viewportSizes[viewport] })
    if (session) helpers.authenticated.add(context)
    try {
      await context.addInitScript(({ origin, theme }) => {
        if (location.origin === origin) try { localStorage.setItem('colorPreference', JSON.stringify(theme)) } catch {}
      }, { origin: config.webUrl.origin, theme })
      return context
    } catch (error) {
      await context.close()
      throw error
    }
  }
  async function capture(route, result) {
    const { credentials } = route
    const { viewport, theme } = result
    const key = JSON.stringify([credentials && [credentials.email, credentials.password], theme, viewport])
    if (!contexts.has(key)) contexts.set(key, openContext(credentials, viewport, theme))
    const context = await contexts.get(key)
    const page = await context.newPage()
    const state = helpers.pages.get(page)
    const { errors, clientErrors } = state
    const waitTimeout = route.waitTimeout ?? Math.min(config.timeout, 10_000)
    async function waitForVisible(locator) {
      if (errors.length) throw new Error(errors.join('\n'))
      const fatal = new Promise((_, reject) => { state.onFatal = reject })
      try {
        await Promise.race([locator.first().waitFor({ state: 'visible', timeout: waitTimeout }), fatal])
      } finally {
        state.onFatal = undefined
      }
    }
    try {
      const settle = await navigate(page, route.url, config, signal)
      if (errors.length) throw new Error(errors.join('\n'))
      const destination = new URL(page.url())
      if (destination.origin !== config.webUrl.origin) throw new Error('The route redirected to another origin.')
      if (route.credentials && destination.pathname === '/auth/login' && new URL(route.url).pathname !== '/auth/login') throw new Error('The route redirected to login.')
      if (route.waitFor) await waitForVisible(page.getByText(route.waitFor))
      if (route.selector) await waitForVisible(page.locator(route.selector))
      for (const selector of route.click) await page.locator(selector).click()
      if (route.click.length) await settle()
      const screenshot = `${route.name}-${viewport}-${theme}.png`
      await page.screenshot({ path: resolve(config.outDir, screenshot), fullPage: true })
      result.screenshot = screenshot
      await helpers.assertPageClean(page)
    } catch (error) {
      if (clientErrors.length) throw new Error([message(error), ...clientErrors].join('\n'))
      throw error
    } finally {
      await page.close()
    }
  }
  try {
    await Promise.all(Array.from({ length: Math.min(config.concurrency, queue.length) }, async () => {
      while (queue.length && !signal.aborted) {
        const { route, result } = queue.shift()
        try {
          await capture(route, result)
          result.ok = true
        } catch (error) {
          Object.assign(result, { ok: false, error: message(error) })
        }
      }
    }))
  } finally {
    await Promise.all([...contexts.values()].map((opening) => opening.then((context) => context.close(), () => {})))
  }
}

async function captureContactSheet(browser, outDir, captures, timeout, contactSheetContexts) {
  const path = resolve(outDir, 'contact-sheet.png')
  const panels = captures.map(({ route, viewport, theme, screenshot }) => {
    const png = readFileSync(resolve(outDir, screenshot)).toString('base64')
    return `<figure><figcaption>${route} · ${viewport} · ${theme}</figcaption><img src="data:image/png;base64,${png}"></figure>`
  })
  const context = await browser.newContext({ viewport: { width: sizes.desktop.width, height: 1 } })
  contactSheetContexts.add(context)
  try {
    const page = await context.newPage()
    await page.setContent(`<!doctype html><style>
      body { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin: 16px; background: #e5e7eb; font: 18px system-ui; }
      figure { margin: 0; } figcaption { padding: 8px; background: white; } img { display: block; width: 100%; }
    </style>${panels.join('')}`, { timeout })
    await page.screenshot({ path, fullPage: true, timeout })
    return path
  } finally {
    await context.close()
  }
}

async function verify(config) {
  const { outDir, apiUrl, webUrl } = config
  mkdirSync(outDir, { recursive: true })
  const report = { webUrl: webUrl.href, apiUrl: apiUrl.href, captures: [], errors: [] }
  const controller = new AbortController()
  const { signal } = controller
  const servers = ownServers({ root, api, web }, outDir, signal)
  const abort = (error) => controller.abort(error)
  const interrupt = (event) => abort(`Verification interrupted by ${event}.`)
  process.on('unhandledRejection', abort).on('uncaughtException', abort).on('SIGINT', interrupt).on('SIGTERM', interrupt)
  const stopped = new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }))
  let browser
  let workflowTimer
  let workflowBrowserErrors
  let workflowClientErrors
  const recordError = (error) => report.errors.push(message(error))
  const work = async () => {
    const { chromium } = createRequire(resolve(web, 'package.json'))('@playwright/test')
    browser = chromium.launch({ timeout: config.timeout, handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false })
    const [active] = await Promise.all([browser, servers.start(config)])
    signal.throwIfAborted()
    const helpers = browserHelpers(active, config)
    if (!config.skipCaptures) await captureRoutes(config, helpers, report.captures, signal)
    const successful = report.captures.filter(({ ok }) => ok)
    const contactSheet = successful.length >= 2 && !signal.aborted
      ? captureContactSheet(active, outDir, successful, config.timeout, helpers.contactSheetContexts).then((path) => { report.contactSheet = path })
      : undefined
    if (!config.script || signal.aborted) return contactSheet
    report.workflow = { path: config.script, ok: false }
    workflowBrowserErrors = helpers.workflowBrowserErrors
    workflowClientErrors = helpers.workflowClientErrors
    workflowBrowserErrors.length = 0
    workflowClientErrors.length = 0
    const deadline = Math.min(Math.max(config.timeout * 4, 120_000), 2_147_483_647)
    workflowTimer = setTimeout(() => abort(new Error(`Workflow timed out after ${deadline} ms.`)), deadline)
    const workflow = import(pathToFileURL(config.script).href).then(async ({ default: runWorkflow }) => {
      signal.throwIfAborted()
      const { newContext, loginContext, assertPageClean } = helpers
      await runWorkflow({ browser: active, newContext, loginContext, assertPageClean, webUrl: webUrl.origin, apiUrl: apiUrl.origin, outDir })
      report.workflow.ok = true
    })
    await Promise.all([
      contactSheet?.catch(recordError),
      workflow.catch(recordError).finally(() => clearTimeout(workflowTimer)),
    ])
  }
  await Promise.race([work(), stopped]).catch((error) => {
    recordError(error)
    abort(error)
  })
  clearTimeout(workflowTimer)
  const cleanup = [servers.close(), browser?.then((active) => active.close(), () => {})]
  for (const result of await Promise.allSettled(cleanup)) if (result.status === 'rejected') report.errors.push(message(result.reason))
  await immediate()
  if (signal.aborted) {
    const reason = message(signal.reason)
    if (!report.errors.includes(reason)) report.errors.push(reason)
    if (report.workflow) report.workflow.ok = false
  }
  const browserErrors = [...(workflowBrowserErrors ?? []), ...(workflowClientErrors ?? [])]
  if (!report.workflow?.ok && browserErrors.length) report.browserErrors = browserErrors
  const failedCaptures = report.captures.filter((capture) => !capture.ok)
    .map(({ route, viewport, theme, error }) => ({ route, viewport, theme, error }))
  const failures = failedCaptures.length
  report.ok = failures === 0 && report.errors.length === 0
  const reportPath = resolve(outDir, 'report.json')
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`)
  const summary = JSON.stringify({
    ok: report.ok, captures: report.captures.length, failures, workflow: report.workflow?.ok,
    errors: report.errors, browserErrors: report.browserErrors, report: reportPath, contactSheet: report.contactSheet,
    failedCaptures: failures > 0 ? failedCaptures : undefined,
  })
  await new Promise((done) => process.stdout.write(`${summary}\n`, done))
  process.exit(report.ok ? 0 : 1)
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  try {
    const config = readConfig(process.argv.slice(process.argv[2] === '--' ? 3 : 2))
    if (config.help) console.log(`Usage: pnpm verify:ui ${Object.keys(options).map((name) => `[--${name}${options[name].type === 'string' ? ' <value>' : ''}]`).join(' ')}`)
    else await verify(config)
  } catch (error) {
    console.error(`verify:ui: ${message(error)}`)
    process.exitCode = 1
  }
}

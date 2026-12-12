import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { closeSync, lstatSync, openSync, readdirSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const host = (url) => url.hostname.replace(/^\[|\]$/g, '')
const port = (url) => Number(url.port || (url.protocol === 'https:' ? 443 : 80))
export const local = (url) => ['127.0.0.1', 'localhost', '::1'].includes(host(url))

export function isApiBuildFresh(root) {
  const server = statSync(resolve(root, 'apps/api/dist/server.mjs'), { throwIfNoEntry: false })
  if (!server?.isFile()) return false
  function isCurrent(path) {
    const item = lstatSync(path, { throwIfNoEntry: false })
    if (!item || item.mtimeMs > server.mtimeMs) return false
    return !item.isDirectory() || readdirSync(path).every((name) =>
      name === 'node_modules' || isCurrent(resolve(path, name)))
  }
  return [
    'apps/api/src', 'apps/api/package.json', 'apps/api/scripts/build-production.ts',
    'packages/kalongan-gis/src', 'packages/kalongan-gis/package.json',
    'packages/sprindle/src', 'packages/sprindle/dist', 'packages/sprindle/package.json',
  ].every((path) => isCurrent(resolve(root, path)))
}

function launch(log, command, args, cwd, vars) {
  const fd = openSync(log, 'w')
  try {
    const child = spawn(command, args, { cwd, env: { ...process.env, ...vars }, detached: true, stdio: ['ignore', fd, fd] })
    const task = { pid: child.pid, log }
    task.closed = once(child, 'close').then(([code, signal]) => task.result = signal ?? code, (error) => task.result = error.message)
    return task
  } finally { closeSync(fd) }
}

function send(pid, signal) {
  try { return process.kill(pid, signal) } catch (error) { if (error.code !== 'ESRCH') throw error; return false }
}

async function stop(tasks) {
  const pids = new Set(tasks.map(({ pid }) => pid).filter(Boolean))
  if (!pids.size) return
  function groups() {
    if (process.platform !== 'linux') return [...pids].map((pid) => process.platform === 'win32' ? pid : -pid).filter((pid) => send(pid, 0))
    const rows = execFileSync('ps', ['-e', '-o', 'pgid=,sid=,stat='], { encoding: 'utf8' }).trim().split('\n')
    return [...new Set(rows.flatMap((row) => {
      const [group, session, state] = row.trim().split(/\s+/)
      return pids.has(Number(session)) && !state.startsWith('Z') ? [-Number(group)] : []
    }))]
  }
  for (const signal of ['SIGTERM', 'SIGKILL']) {
    for (const group of groups()) send(group, signal)
    const deadline = Date.now() + 2_000
    while (groups().length && Date.now() < deadline) await delay(50)
  }
  if (groups().length) throw new Error('An owned process group did not stop.')
  await Promise.all(tasks.map(({ closed }) => closed))
}

async function startServers({ apiUrl, webUrl, start, preview, routes }, { root, api, web }, run, signal) {
  async function service(url, check, boot) {
    let task
    let deadline = AbortSignal.any([signal, AbortSignal.timeout(45_000)])
    while (!deadline.aborted) {
      if (task?.result !== undefined) throw new Error(`Server exited (${task.result}). See ${task.log}.`)
      const response = await fetch(check, { redirect: 'manual', signal: AbortSignal.any([deadline, AbortSignal.timeout(1_000)]) }).catch((error) => error.cause)
      await response?.body?.cancel()
      if (response?.status >= 200 && response.status < 400) return
      if (!task && start && local(url) && response?.code === 'ECONNREFUSED') {
        if (url.protocol !== 'http:') throw new Error(`Use HTTP to start a server at ${url.origin}.`)
        task = await boot()
        deadline = AbortSignal.any([signal, AbortSignal.timeout(45_000)])
      }
      await delay(200, undefined, { signal })
    }
    throw new Error(`HTTP readiness timed out at ${check}.${task ? ` See ${task.log}.` : ''}`)
  }
  async function prepare(name, ...args) {
    const { closed, log } = run(name, 'pnpm', args, root)
    const code = await closed
    if (code !== 0) throw new Error(`${name} failed (${code}). See ${log}.`)
  }
  await Promise.all([
    (start && local(apiUrl) || routes.some((route) => route.credentials)) && service(apiUrl, new URL('/health', apiUrl), async () => {
      if (!isApiBuildFresh(root)) await prepare('api-build', 'exec', 'turbo', 'run', 'build', '--filter=@southneuhof/api')
      return run('api', process.execPath, ['--env-file-if-exists=.env', 'dist/server.mjs'], api, {
        API_PORT: String(port(apiUrl)), BETTER_AUTH_URL: apiUrl.origin, APP_ORIGIN: webUrl.origin,
      })
    }),
    service(webUrl, webUrl, async () => {
      return run('web', process.execPath, ['node_modules/vite/bin/vite.js', ...(preview ? ['preview'] : []), '--host', host(webUrl), '--port', String(port(webUrl)), '--strictPort'], web, {
        WEB_PORT: String(port(webUrl)), VITE_API_URL: apiUrl.origin,
      })
    }),
  ])
}

export function ownServers(paths, outDir, signal) {
  const tasks = []
  const run = (name, ...args) => {
    signal.throwIfAborted()
    const task = launch(resolve(outDir, `${name}.log`), ...args)
    tasks.push(task)
    return task
  }
  return { start: (config) => startServers(config, paths, run, signal), close: () => stop(tasks) }
}

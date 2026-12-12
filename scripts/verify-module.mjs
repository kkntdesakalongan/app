import { spawn, spawnSync } from 'node:child_process'
import { appendFileSync, closeSync, mkdirSync, openSync, readFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { resolve } from 'node:path'
import { parseArgs, stripVTControlCharacters } from 'node:util'

const api = ['--filter', '@southneuhof/api']
const web = ['--filter', '@southneuhof/framework-web']
const options = {
  scope: { type: 'string', default: 'all' },
  'api-test': { type: 'string' },
  'skip-api-test': { type: 'boolean' },
  'web-test': { type: 'string' },
  'skip-web-unit': { type: 'boolean' },
  concurrency: { type: 'string' },
  fast: { type: 'boolean' },
  'fail-fast': { type: 'boolean' },
  help: { type: 'boolean' },
}

function resolveScope(scope) {
  if (['all', 'web', 'api'].includes(scope)) return scope
  if (scope !== 'changed') throw new Error('Give all, web, api, or changed for --scope.')

  const git = (...args) => spawnSync('git', args, { encoding: 'utf8' })
  const status = git('status', '--porcelain=v1', '-z', '--untracked-files=all', '--no-renames')
  if (status.status !== 0) return 'all'
  const paths = status.stdout.split('\0').filter(Boolean).map((entry) => entry.slice(3))
  for (const base of ['@{upstream}', 'origin/main', 'main']) {
    const diff = git('diff', '--name-only', '--no-renames', '-z', `${base}...HEAD`, '--')
    if (diff.status !== 0) continue
    paths.push(...diff.stdout.split('\0').filter(Boolean))
    break
  }
  if (!paths.length) return 'all'
  if (paths.every((path) => path.startsWith('apps/web/'))) return 'web'
  if (paths.every((path) => path.startsWith('apps/api/'))) return 'api'
  return 'all'
}

function resolveConcurrency(raw) {
  if (raw === undefined) {
    const cpus = availableParallelism()
    return Math.min(cpus, 3, Math.max(2, Math.floor(cpus / 2)))
  }
  const parsed = Number.parseInt(raw, 10)
  if (!Number.isFinite(parsed) || parsed < 1 || String(parsed) !== raw.trim()) {
    throw new Error('Give a positive integer for --concurrency.')
  }
  return parsed
}

async function runPool(items, concurrency, worker) {
  const results = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (next < items.length) {
        const index = next++
        results[index] = await worker(items[index])
      }
    }),
  )
  return results
}

function runCommand(command, log, env) {
  const fd = openSync(log, 'w')
  let child
  try {
    child = spawn('pnpm', command, { env, stdio: ['ignore', fd, fd] })
  } finally {
    closeSync(fd)
  }
  return new Promise((done) => {
    let error
    child.once('error', (reason) => { error = reason })
    child.once('close', (status, signal) => {
      if (error || signal) appendFileSync(log, `\n${error?.message ?? `Terminated by ${signal}`}\n`)
      done(status ?? 1)
    })
  })
}

function countNativeWarnings(output) {
  return output.split('\n').filter((line) =>
    /^\s*\d+:\d+\s+warning\s+Review this native control against DESIGN\.md#controls-and-values\b.*vue\/no-restricted-syntax(?:-review)?\s*$/.test(line),
  ).length
}

async function runStep(name, command, outDir, env) {
  if (!command) return { name, status: 'SKIP', log: '-' }

  const log = `${name}.log`
  const path = resolve(outDir, log)
  const start = performance.now()
  console.log(`[start] ${name}`)
  const code = await runCommand(command, path, env)
  const seconds = ((performance.now() - start) / 1000).toFixed(1)
  console.log(`[${code ? 'fail' : 'pass'} ${seconds}s] ${name}`)
  const output = code || name === 'web-lint' ? stripVTControlCharacters(readFileSync(path, 'utf8')) : ''
  const detail = name === 'web-lint' ? `; native-control warnings: ${countNativeWarnings(output)}` : ''
  return { name, status: code ? `FAIL (${code})${detail}` : `PASS${detail}`, log, code, output }
}

async function main() {
  const args = process.argv.slice(process.argv[2] === '--' ? 3 : 2)
  const { values } = parseArgs({ args, options })
  if (values.help) {
    console.log('Usage: pnpm verify:module [--scope <all|web|api|changed>] [--api-test <path> | --skip-api-test] [--web-test <path> | --skip-web-unit] [--concurrency <n>] [--fast] [--fail-fast]')
    return
  }
  if ((values['api-test'] !== undefined && (values['skip-api-test'] || !values['api-test'].trim())) ||
      (values['web-test'] !== undefined && (values['skip-web-unit'] || !values['web-test'].trim()))) {
    throw new Error('Give a nonempty focused test path or skip the suite.')
  }
  const concurrency = resolveConcurrency(values.concurrency)
  const scope = resolveScope(values.scope)
  const verifyApi = scope !== 'web'
  const verifyWeb = scope !== 'api'

  const outDir = resolve('.local/verification/verify-module')
  mkdirSync(outDir, { recursive: true })
  const env = {
    ...process.env,
    NODE_COMPILE_CACHE: process.env.NODE_COMPILE_CACHE ?? resolve('.local/cache/verify-module-node'),
  }
  let failed = false
  const check = async ([name, command]) => {
    const stepEnv = name === 'api-test' ? { ...env, CARTA_SKIP_ROUTES_BUILD: '1' } : env
    const result = await runStep(name, values['fail-fast'] && failed ? null : command, outDir, stepEnv)
    if (result.code) failed = true
    return result
  }

  const surface = ['surface-architecture', verifyWeb && ['run', 'check:surface-architecture']]
  const preparation = verifyApi
    ? ['api-build', ['exec', 'turbo', 'run', 'build', '--filter=@southneuhof/api']]
    : ['sprindle-build', ['--filter', '@southneuhof/sprindle', 'build']]
  const building = check(preparation)
  const apiTest = values['api-test'] ? ['test:focused', '--', values['api-test']] : ['test']
  const webUnit = values['web-test'] ? ['test:focused', '--', values['web-test']] : ['test:unit']
  const skipWebUnit = values['skip-web-unit'] || (values.fast && values['web-test'] === undefined)
  const apiSuite = ['api-test', verifyApi && !values['skip-api-test'] && [...api, ...apiTest]]
  const apiLint = ['api-lint', verifyApi && [...api, 'lint']]
  const webTypes = ['web-type-check', verifyWeb && [...web, 'type-check']]
  const webSuite = ['web-unit', verifyWeb && !skipWebUnit && [...web, ...webUnit]]
  const webLint = ['web-lint', verifyWeb && [...web, 'lint']]
  const earlyChecks = verifyApi && concurrency > 1 && !values['fail-fast']
  if (!earlyChecks) await building
  const checks = earlyChecks
    ? [preparation, surface, webLint, apiLint, apiSuite, webTypes, webSuite]
    : [preparation, apiSuite, apiLint, webTypes, webSuite, surface, webLint]
  const results = await runPool(checks, concurrency, async (step) => {
    if (step === preparation) return building
    if (step === apiSuite && (await building).code !== 0) return check(['api-test', false])
    if (step === webTypes || step === webSuite) await building
    return check(step)
  })
  console.log(`\nLogs: ${outDir}\n`)
  const resultWidth = Math.max(...results.map(({ status }) => status.length), 'Result'.length) + 2
  console.log(`${'Step'.padEnd(22)}${'Result'.padEnd(resultWidth)}Log`)
  for (const { name, status, log } of results) console.log(`${name.padEnd(22)}${status.padEnd(resultWidth)}${log}`)
  for (const { name, code, output } of results) {
    if (!code) continue
    const lines = output.trimEnd().split('\n')
    const end = lines.findLastIndex((line) => line.trim() && !/^\s*\[?(?:ELIFECYCLE|ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL)\b/.test(line)) + 1
    console.log(`\n${name} (last 35 lines)\n${lines.slice(Math.max(0, end - 35), end).join('\n')}`)
    process.exitCode = 1
  }
}

try {
  await main()
} catch (error) {
  console.error(`verify:module: ${error.message}`)
  process.exitCode = 1
}

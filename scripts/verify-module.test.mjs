import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const verifier = fileURLToPath(new URL('./verify-module.mjs', import.meta.url))

function run(t, args, { stageSize = 0, failure, changes, committed = [] } = {}) {
  const cwd = mkdtempSync(join(tmpdir(), 'verify-module-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const bin = join(cwd, 'bin')
  mkdirSync(bin)
  if (changes) {
    const git = (...args) => {
      const result = spawnSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd, encoding: 'utf8' })
      assert.equal(result.status, 0, result.stderr)
    }
    const put = (file) => {
      const path = join(cwd, file)
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, '')
    }
    git('init', '--quiet')
    writeFileSync(join(cwd, '.git/info/exclude'), '/bin/\n')
    if (committed.length) {
      git('commit', '--quiet', '--allow-empty', '-m', 'Base')
      git('branch', 'verify-base')
      git('branch', '--set-upstream-to=verify-base')
      committed.forEach(put)
      git('add', '--', ...committed)
      git('commit', '--quiet', '-m', 'Change API')
    }
    changes.forEach(put)
  }
  const callsPath = join(bin, 'calls.jsonl')
  const command = join(bin, 'pnpm')
  writeFileSync(command, `#!/usr/bin/env node
const { appendFileSync, readFileSync } = require('node:fs')
const { setTimeout: delay } = require('node:timers/promises')
const args = process.argv.slice(2)
const callsPath = process.env.VERIFY_CALLS
appendFileSync(callsPath, JSON.stringify(args) + '\\n')
if (args.includes(process.env.VERIFY_FAILURE)) {
  for (let line = 1; line <= 38; line++) console.error('Compiler diagnostic ' + line)
  console.error('ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL Command failed')
  console.error('[ELIFECYCLE] Command failed with exit code 3')
  process.exitCode = 3
} else if (args[0] === '--filter' && args[2] !== 'build') {
  waitForChecks()
}
async function waitForChecks() {
  const deadline = Date.now() + 4000
  while (${stageSize} > 0 && readFileSync(callsPath, 'utf8').trim().split('\\n').length < ${stageSize} + 2) {
    if (Date.now() >= deadline) {
      console.error('The remaining checks did not start while this check was running.')
      process.exitCode = 4
      return
    }
    await delay(20)
  }
  if (args[2] !== 'lint') return
  console.log('  3:7  warning  Review this native control against DESIGN.md#controls-and-values.  vue/no-restricted-syntax')
  console.log('  5:7  warning  Review this native control against DESIGN.md#controls-and-values  vue/no-restricted-syntax')
  console.log('  9:7  warning  Review this slot override.  vue/no-restricted-syntax')
  console.log('  2:1  error    Review this native control against DESIGN.md#controls-and-values.  vue/no-restricted-syntax')
}
`, { mode: 0o755 })
  const result = spawnSync(process.execPath, [verifier, ...args], {
    cwd,
    env: {
      ...process.env,
      PATH: bin + delimiter + process.env.PATH,
      GIT_CEILING_DIRECTORIES: dirname(cwd),
      VERIFY_CALLS: callsPath,
      VERIFY_FAILURE: failure,
    },
    encoding: 'utf8',
    timeout: 12_000,
  })
  assert.ifError(result.error)
  const calls = readFileSync(callsPath, 'utf8').trim().split('\n').map((line) => JSON.parse(line))
  return { ...result, calls, logs: join(cwd, '.local/verification/verify-module') }
}

test('runs independent web checks in parallel after a failed API build and reports failures', (t) => {
  const result = run(t, ['--fast', '--concurrency', '3', '--api-test', 'src/auth spec.ts', '--web-test', 'roles.spec.ts'], {
    stageSize: 3, failure: '--filter=@southneuhof/api',
  })
  assert.equal(result.status, 1)
  assert.deepEqual(result.calls.map(JSON.stringify).sort(), [
    ['exec', 'turbo', 'run', 'build', '--filter=@southneuhof/api'],
    ['--filter', '@southneuhof/framework-web', 'type-check'],
    ['--filter', '@southneuhof/framework-web', 'lint'],
    ['--filter', '@southneuhof/api', 'lint'],
    ['--filter', '@southneuhof/framework-web', 'test:focused', '--', 'roles.spec.ts'],
    ['run', 'check:surface-architecture'],
  ].map(JSON.stringify).sort())
  assert.match(result.stdout, /api-test\s+SKIP/)
  assert.match(result.stdout, /web-type-check\s+PASS/)
  assert.match(result.stdout, /web-unit\s+PASS/)
  assert.match(result.stdout, /api-build\s+FAIL \(3\)/)
  assert.match(result.stdout, /Step\s+Result\s+Log[\s\S]+api-build \(last 35 lines\)\nCompiler diagnostic 4\n/)
  assert.match(result.stdout, /Compiler diagnostic 38\n/)
  assert.doesNotMatch(result.stdout, /ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL|ELIFECYCLE/)
  assert.match(readFileSync(join(result.logs, 'api-build.log'), 'utf8'), /ELIFECYCLE/)
  assert.match(result.stdout, /native-control warnings: 2\b/)
  assert.match(readFileSync(join(result.logs, 'web-lint.log'), 'utf8'), /Review this slot override/)
})

test('fail-fast skips subsequent steps without running them', (t) => {
  const result = run(t, ['--fail-fast'], { failure: '--filter=@southneuhof/api' })
  assert.equal(result.status, 1)
  assert.deepEqual(result.calls, [['exec', 'turbo', 'run', 'build', '--filter=@southneuhof/api']])
  assert.match(result.stdout, /web-lint\s+SKIP/)
  assert.equal(existsSync(join(result.logs, 'web-lint.log')), false)
})

const apiSteps = ['--filter=@southneuhof/api', 'test', 'lint']
const webChecks = ['type-check', 'check:surface-architecture', 'lint']
const webSteps = ['type-check', 'test:unit', 'check:surface-architecture', 'lint']
const allSteps = [...apiSteps, ...webSteps]

test('includes committed API changes and uncommitted web changes in changed scope', (t) => {
  const result = run(t, ['--scope', 'changed', '--concurrency', '1'], {
    committed: ['apps/api/src/routes/new.ts'], changes: ['apps/web/new.vue'],
  })
  assert.equal(result.status, 0, result.stdout + result.stderr)
  assert.deepEqual(result.calls.map((call) => call.at(-1)), allSteps)
})

for (const [args, changes, steps] of [
  [['--scope', 'web'], undefined, ['build', ...webSteps]],
  [['--scope', 'web', '--fast'], undefined, ['build', ...webChecks]],
  [['--scope', 'api'], undefined, apiSteps],
  [['--scope', 'api', '--skip-api-test'], undefined, [apiSteps[0], 'lint']],
  [['--scope', 'changed'], ['apps/web/new file.vue'], ['build', ...webSteps]],
  [['--scope', 'changed'], ['apps/api/new.ts'], apiSteps],
  [['--scope', 'changed'], ['apps/web/new.vue', 'packages/loom/shared.ts'], allSteps],
  [['--scope', 'changed'], undefined, allSteps],
]) {
  test(`selects checks for ${args.join(' ')} with ${changes?.join(', ') ?? 'no Git repository'}`, (t) => {
    const result = run(t, [...args, '--concurrency', '1'], { changes })
    assert.equal(result.status, 0, result.stdout + result.stderr)
    assert.deepEqual(result.calls.map((call) => call.at(-1)), steps)
  })
}

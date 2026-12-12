import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { parseArgs, stripVTControlCharacters } from 'node:util'

const api = ['--filter', '@southneuhof/api']
const web = ['--filter', '@southneuhof/framework-web']
const options = {
  generate: { type: 'string' },
  db: { type: 'boolean' },
  'skip-db': { type: 'boolean' },
}

export function planSteps(args) {
  const { values } = parseArgs({ args: args[0] === '--' ? args.slice(1) : args, options })
  const { generate, db, 'skip-db': skipDb } = values
  if (generate !== undefined && !generate.trim()) throw new Error('Give a nonempty name for --generate.')

  const steps = []
  if (generate) steps.push(['db:generate', [...api, 'exec', 'drizzle-kit', 'generate', '--name', generate]])
  if (!skipDb && (db || generate)) {
    for (const name of ['db:migrate', 'db:migrate:test', 'db:seed', 'db:seed:test']) steps.push([name, [...api, name]])
  }
  steps.push(['contract:build', [...api, 'contract:build']], ['routes:generate', [...web, 'routes:generate']])
  return steps
}

async function runStep(name, args) {
  const start = performance.now()
  const child = spawn('pnpm', args, { stdio: ['ignore', 'pipe', 'pipe'] })
  const tail = []
  const record = (line) => {
    const text = stripVTControlCharacters(line)
    if (/^\s*\[?(?:ELIFECYCLE|ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL)\b/.test(text)) return
    tail.push(text)
    if (tail.length > 35) tail.shift()
  }
  for (const input of [child.stdout, child.stderr]) createInterface({ input }).on('line', record)
  const code = await new Promise((done) => {
    child.once('error', (error) => record(error.message))
    child.once('close', (status, signal) => {
      if (signal) record(`Terminated by ${signal}.`)
      done(status ?? 1)
    })
  })
  const seconds = ((performance.now() - start) / 1000).toFixed(1)
  if (code === 0) console.log(`[pass ${seconds}s] ${name}`)
  else console.error(`[fail ${seconds}s] ${name}\n${tail.join('\n')}`)
  return code
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  try {
    for (const [name, args] of planSteps(process.argv.slice(2))) {
      const code = await runStep(name, args)
      if (code === 0) continue
      process.exitCode = code
      break
    }
  } catch (error) {
    console.error(`module:sync: ${error.message}`)
    process.exitCode = 1
  }
}

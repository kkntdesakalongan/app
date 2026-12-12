import { createHash, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { glob, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import process from 'node:process'

const appRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))
const root = resolve(process.argv[2] ?? appRoot)
const optionsDir = resolve(appRoot, 'src/router/file-routing')
const optionsPath = resolve(optionsDir, 'options.ts')
const navigationPath = resolve(root, 'src/manifest/navigation.ts')
const routesDir = resolve(root, 'src/routes')
const declaration = resolve(root, 'src/route-map.d.ts')
const cache = resolve(root, 'node_modules/.cache/carta-route-types.sha256')

async function readIfPresent(path) {
  return readFile(path, 'utf8').catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
}

const routes = []
for await (const path of glob('**/*.{route,layout}.vue', { cwd: routesDir })) routes.push(path)
routes.sort()
const inputs = [
  navigationPath,
  optionsPath,
  fileURLToPath(import.meta.url),
  ...['layout-groups.ts', 'names.ts', 'validate-routes.ts'].map((file) => resolve(optionsDir, file)),
  ...routes.map((path) => resolve(routesDir, path)),
]
const [cached, contents] = await Promise.all([readIfPresent(cache), Promise.all(inputs.map((path) => readFile(path, 'utf8')))])
const hash = createHash('sha256')
  .update(JSON.stringify([routes, contents]))
  .digest('hex')
if (cached === hash && existsSync(declaration)) process.exit(0)

const [{ runnerImport }, { createRoutesContext, resolveOptions }] = await Promise.all([import('vite'), import('vue-router/unplugin')])
const { module } = await runnerImport(optionsPath, { root: appRoot, configFile: false, envDir: false })
const { module: manifest } = await runnerImport(navigationPath, { root: appRoot, configFile: false, envDir: false })
const options = module.fileRouteOptions(manifest.navigation)
const suffix = `.${randomUUID()}.tmp`
const temporary = declaration + suffix
const temporaryCache = cache + suffix
const context = createRoutesContext(resolveOptions({ ...options, dts: temporary, root, watch: false }))

try {
  await context.scanPages(false)
  const next = await readFile(temporary, 'utf8')
  const previous = await readIfPresent(declaration)
  if (next !== previous) await rename(temporary, declaration)
  await mkdir(dirname(cache), { recursive: true })
  await writeFile(temporaryCache, hash)
  await rename(temporaryCache, cache)
} finally {
  await Promise.all([rm(temporary, { force: true }), rm(temporaryCache, { force: true })])
}

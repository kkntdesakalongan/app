import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const tooling = import.meta.resolve('@southneuhof/sprindle/tooling')
if (!existsSync(fileURLToPath(tooling))) {
  execFileSync('pnpm', ['--filter', '@southneuhof/sprindle', 'build'], { cwd: root, stdio: 'inherit' })
}

const { generateRoutes, writeOpenApiFile } = await import('@southneuhof/sprindle/tooling')
const { compileApiContract } = await import('../src/openapi')
await generateRoutes({ root, routesDir: 'src/routes' })
const { manifest: routeManifest } = await import('../.sprindle/routes.js')
await writeOpenApiFile(join(root, '.carta/openapi.json'), compileApiContract(routeManifest))

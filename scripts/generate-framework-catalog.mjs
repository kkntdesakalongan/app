import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const workspace = fileURLToPath(new URL('..', import.meta.url))
const ts = createRequire(new URL('../packages/loom/package.json', import.meta.url))('typescript')

function packageCatalog(root, title) {
  const { name, exports } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const buildPath = join(root, 'tsconfig.build.json')
  const build = existsSync(buildPath) ? ts.getParsedCommandLineOfConfigFile(buildPath, {}, {
    ...ts.sys, readDirectory: () => [], onUnRecoverableConfigFileDiagnostic: () => {},
  }) : undefined
  const entries = Object.entries(exports).map(([subpath, target]) => {
    const published = resolve(root, typeof target === 'string' ? target : target.types ?? target.default)
    const file = build?.options.outDir && published.startsWith(build.options.outDir + '/')
      ? join(build.options.rootDir, relative(build.options.outDir, published).replace(/\.d\.ts$/, '.ts'))
      : published
    return { specifier: subpath === '.' ? name : name + subpath.slice(1), file }
  })
  const options = {
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    types: [],
    noLib: true,
  }
  const host = ts.createCompilerHost(options)
  host.resolveModuleNames = (names, importer) => names.map((specifier) => specifier.startsWith('.')
    ? ts.resolveModuleName(specifier, importer, options, host).resolvedModule
    : undefined)
  const program = ts.createProgram(entries.map(({ file }) => file), options, host)
  const checker = program.getTypeChecker()
  const lines = [`# ${title} catalog`, '', 'Generated from the public package exports. Run `pnpm run catalog:generate` to update.', '']
  for (const { specifier, file } of entries) {
    const source = program.getSourceFile(file)
    const module = source && checker.getSymbolAtLocation(source)
    if (!module) throw new Error(`Cannot read exports for ${specifier} at ${file}.`)
    const names = checker.getExportsOfModule(module).map((symbol) => symbol.getName()).sort()
    const path = relative(root, file).replaceAll('\\', '/')
    lines.push(`## \`${specifier}\``, '', `[Source exports](${path})`, '')
    for (let index = 0; index < names.length; index += 6) {
      lines.push(names.slice(index, index + 6).map((name) => `\`${name}\``).join(', ') + (index + 6 < names.length ? ',' : ''))
    }
    lines.push('')
  }
  return { path: join(root, 'CATALOG.md'), content: lines.join('\n') }
}

export function buildFrameworkCatalogs(root = workspace) {
  return ['Loom', 'Sprindle'].map((title) => packageCatalog(join(root, 'packages', title.toLowerCase()), title))
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check')
  for (const { path, content } of buildFrameworkCatalogs()) {
    const label = relative(workspace, path)
    if (!check) {
      writeFileSync(path, content)
      console.log(`Wrote ${label}`)
    } else if (!existsSync(path) || readFileSync(path, 'utf8') !== content) {
      console.error(`Framework catalog is out of date: ${label}. Run pnpm run catalog:generate.`)
      process.exitCode = 1
    }
  }
  if (check && !process.exitCode) console.log('Framework catalogs are up to date.')
}

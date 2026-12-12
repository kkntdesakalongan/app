import { readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, extname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const workspaceRoot = fileURLToPath(new URL('..', import.meta.url))
const require = createRequire(new URL('../packages/loom/package.json', import.meta.url))
const ts = require('typescript')
const { parse } = require('vue/compiler-sfc')

const web = 'apps/web'
const webForbidden = ['@southneuhof/api', '@southneuhof/sdk', 'hono', 'drizzle-orm']
const loom = '@southneuhof/loom'
const sprindle = '@southneuhof/sprindle'
const apps = ['apps', '@southneuhof/api', '@southneuhof/framework-web']
const boundaries = {
  [web]: webForbidden,
  'packages/loom': [sprindle, ...apps],
  'packages/sprindle': [loom, ...apps],
  'packages/spool': [loom, sprindle, ...apps],
  'packages/utilities': [loom, sprindle, ...apps],
}
const packagePaths = {
  'apps/api': '@southneuhof/api',
  'packages/sdk': '@southneuhof/sdk',
  'packages/loom': loom,
  'packages/sprindle': sprindle,
}
const skipped = new Set(['node_modules', 'dist', 'coverage'])
const scriptExtension = /^(?:\.[cm]?[jt]sx?|\.vue)$/

function isWithin(path, base) {
  return path === base || path.startsWith(base + '/')
}

function* sourceFiles(root, dir) {
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    if (entry.name.startsWith('.') || skipped.has(entry.name)) continue
    const path = dir + '/' + entry.name
    if (entry.isDirectory()) yield* sourceFiles(root, path)
    if (entry.isFile() && scriptExtension.test(extname(path))) yield path
  }
}

function* imports(source, path, offset = 0) {
  const script = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true)
  function* visit(node) {
    let specifier
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) specifier = node.moduleSpecifier
    if (ts.isExternalModuleReference(node)) specifier = node.expression
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) specifier = node.argument.literal
    if (ts.isCallExpression(node) && (
      node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(node.expression) && node.expression.text === 'require')
    )) specifier = node.arguments[0]
    if (specifier && ts.isStringLiteralLike(specifier)) {
      yield [specifier.text, offset + script.getLineAndCharacterOfPosition(specifier.getStart(script)).line + 1]
    }
    for (const child of node.getChildren(script)) yield* visit(child)
  }
  yield* visit(script)
}

function moduleImports(source, path) {
  if (!path.endsWith('.vue')) return imports(source, path)
  const { script, scriptSetup } = parse(source, { filename: path }).descriptor
  return [script, scriptSetup].filter(Boolean).flatMap((block) => {
    const offset = block.loc.start.line - 1
    return block.src ? [[block.src, offset + 1]] : [...imports(block.content, path + '.' + (block.lang ?? 'js'), offset)]
  })
}

function forbiddenImport(root, path, specifier, forbidden) {
  const target = specifier.startsWith('.')
    ? relative(root, resolve(root, dirname(path), specifier)).replaceAll('\\', '/')
    : specifier
  return forbidden.some((base) => isWithin(target, base)) ||
    Object.entries(packagePaths).some(([dir, name]) => forbidden.includes(name) && isWithin(target, dir))
}

function compilerDiagnostics(root) {
  const diagnostics = []
  const settings = {
    'apps/web/tsconfig.app.json': ['strictNullChecks', 'strictTemplates', 'checkUnknownProps', 'checkUnknownSlots', 'checkUnknownComponents'],
    'packages/loom/tsconfig.json': ['strict', 'strictTemplates', 'checkUnknownProps', 'checkUnknownSlots'],
    'apps/api/tsconfig.json': ['strict'],
    'packages/sprindle/tsconfig.json': ['strict'],
    'packages/spool/tsconfig.json': ['strict', 'noUncheckedIndexedAccess', 'exactOptionalPropertyTypes'],
  }
  for (const [path, required] of Object.entries(settings)) {
    const file = join(root, path)
    const { config, error } = ts.readConfigFile(file, ts.sys.readFile)
    const parsed = ts.getParsedCommandLineOfConfigFile(file, {}, {
      ...ts.sys, readDirectory: () => [], onUnRecoverableConfigFileDiagnostic: () => {},
    })
    if (error || !parsed) {
      diagnostics.push(`${path}:1: cannot read TypeScript compiler options`)
      continue
    }
    const options = { ...parsed.options, ...config.vueCompilerOptions }
    for (const setting of required) {
      if (options[setting] !== true) diagnostics.push(`${path}:1: ${setting} must be enabled`)
    }
    if (options.strict === true && options.strictNullChecks === false) {
      diagnostics.push(`${path}:1: strictNullChecks must be enabled`)
    }
  }
  return diagnostics
}

export function checkWorkspace(root = workspaceRoot) {
  const diagnostics = compilerDiagnostics(root)
  const manifest = JSON.parse(readFileSync(join(root, web, 'package.json'), 'utf8'))
  for (const section of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
    for (const [name, version] of Object.entries(manifest[section] ?? {})) {
      const alias = version.match(/^npm:(.+)@[^@]+$/)?.[1]
      if (webForbidden.includes(name) || webForbidden.includes(alias)) {
        diagnostics.push(`${web}/package.json:1: ${section} must not include ${name}`)
      }
    }
  }
  for (const [dir, forbidden] of Object.entries(boundaries)) {
    for (const path of sourceFiles(root, dir)) {
      for (const [specifier, line] of moduleImports(readFileSync(join(root, path), 'utf8'), path)) {
        if (forbiddenImport(root, path, specifier, forbidden)) {
          diagnostics.push(`${path}:${line}: ${dir} must not import ${specifier}`)
        }
      }
    }
  }
  return diagnostics.sort()
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const diagnostics = checkWorkspace()
  if (diagnostics.length) {
    console.error(diagnostics.join('\n'))
    process.exitCode = 1
  } else {
    console.log('Surface architecture checks passed.')
  }
}

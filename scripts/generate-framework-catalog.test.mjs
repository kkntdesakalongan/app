import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { buildFrameworkCatalogs } from './generate-framework-catalog.mjs'

test('catalogs list the public names and subpaths exposed by package exports', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'carta-catalog-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const write = (path, content) => {
    const file = join(root, 'packages', path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content))
  }
  write('loom/package.json', { name: '@fixture/loom', exports: { '.': './src/index.ts', './inputs': './src/opt-in.ts' } })
  write('loom/src/index.ts', "export { default as PublicView } from './InternalView.vue'; export * from './helper'")
  write('loom/src/InternalView.vue', '<template><div /></template>')
  write('loom/src/helper.ts', 'const privateValue = 1; export type PublicType = typeof privateValue')
  write('loom/src/opt-in.ts', 'export const optIn = 1')
  write('loom/src/internal.ts', 'export const privateExport = 1')

  write('sprindle/package.json', { name: '@fixture/sprindle', exports: { '.': { types: './dist/main.d.ts' } } })
  write('sprindle/tsconfig.build.json', { compilerOptions: { rootDir: 'src', outDir: 'dist' } })
  write('sprindle/src/main.ts', "export { handler as route } from './handler.js'")
  write('sprindle/src/handler.ts', 'export const handler = () => true; export const hidden = false')

  const [loom, sprindle] = buildFrameworkCatalogs(root)
  assert.match(loom.content, /## `@fixture\/loom`\n\n\[Source exports\]\(src\/index\.ts\)\n\n`PublicType`, `PublicView`/)
  assert.match(loom.content, /## `@fixture\/loom\/inputs`\n\n\[Source exports\]\(src\/opt-in\.ts\)\n\n`optIn`/)
  assert.doesNotMatch(loom.content, /privateValue|privateExport|InternalView/)
  assert.match(sprindle.content, /\[Source exports\]\(src\/main\.ts\)\n\n`route`/)
  assert.doesNotMatch(sprindle.content, /`handler`|`hidden`/)
})

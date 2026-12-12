import { RuleTester } from 'oxlint/plugins-dev'
import { describe, it } from 'vitest'
import { routeAuthorization, routePrimitives } from './oxlint-plugin.mjs'

RuleTester.describe = describe
RuleTester.it = it

const ruleTester = new RuleTester({
  languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
})

ruleTester.run('route-authorization', routeAuthorization, {
  valid: [
    {
      name: 'guarded canonical factories and defineRoute',
      code: `
        import { defineRoute, list, detail, create, update, deleteRoute } from '@southneuhof/sprindle'
        defineRoute({ authorize: [] })
        list({ authorize: [] })
        detail({ authorize: [] })
        create({ authorize: [] })
        update({ authorize: [] })
        deleteRoute({ authorize: [] })
      `,
      filename: 'src/routes/example/example.ts',
    },
    {
      name: 'aliased Sprindle factory',
      code: `
        import { list as makeList } from '@southneuhof/sprindle'
        makeList({ authorize: [] })
      `,
      filename: 'src/routes/example/example.ts',
    },
    {
      name: 'authenticated alone',
      code: `
        import { defineRoute, authenticated } from '@southneuhof/sprindle'
        defineRoute({ authorize: [authenticated()] })
      `,
      filename: 'src/routes/example/example.ts',
    },
    {
      name: 'permission guard alone',
      code: `
        import { list } from '@southneuhof/sprindle'
        import { requirePermission } from '../../identity'
        list({ ...requirePermission('list-example') })
      `,
      filename: 'src/routes/example/example.ts',
    },
    {
      name: 'public health route',
      code: `
        import { defineRoute } from '@southneuhof/sprindle'
        defineRoute({})
      `,
      filename: 'src/routes/health/+server.ts',
    },
    {
      name: 'public auth route',
      code: `
        import { defineRoute } from '@southneuhof/sprindle'
        defineRoute({})
      `,
      filename: 'src/routes/api/auth/sign-in/email/+server.ts',
    },
    {
      name: 'custom route inherits authentication',
      code: `
        import { defineRoute } from '@southneuhof/sprindle'
        defineRoute({ action: () => ({ ok: true }) })
      `,
      filename: 'src/routes/(authenticated)/me/+server.ts',
    },
  ],
  invalid: [
    {
      name: 'all guarded factories require authorize',
      code: `
        import { defineRoute, list, detail, create, update, deleteRoute } from '@southneuhof/sprindle'
        defineRoute({})
        list({})
        detail({})
        create({})
        update({})
        deleteRoute({})
      `,
      filename: 'src/routes/example/example.ts',
      errors: [
        { messageId: 'missingAuthorize', line: 3 },
        { messageId: 'missingAuthorize', line: 4 },
        { messageId: 'missingAuthorize', line: 5 },
        { messageId: 'missingAuthorize', line: 6 },
        { messageId: 'missingAuthorize', line: 7 },
        { messageId: 'missingAuthorize', line: 8 },
      ],
    },
    {
      name: 'authenticated and permission guard are redundant',
      code: `
        import { list, authenticated } from '@southneuhof/sprindle'
        import { requirePermission } from '../../identity'
        list({ authorize: [authenticated()], ...requirePermission('list-example') })
      `,
      filename: 'src/routes/example/example.ts',
      errors: [{ messageId: 'redundantAuthenticated', line: 4 }],
    },
    {
      name: 'scoped resource factory still requires authorize',
      code: `
        import { forScope } from '@southneuhof/sprindle'
        const { list: makeList } = forScope()
        makeList({})
      `,
      filename: 'src/routes/(authenticated)/users/list/+server.ts',
      errors: [{ messageId: 'missingAuthorize', line: 4 }],
    },
    {
      name: 'permission guard before authenticated is also redundant',
      code: `
        import { list, authenticated } from '@southneuhof/sprindle'
        import { requirePermission } from '../../identity'
        list({ ...requirePermission('list-example'), authorize: [authenticated()] })
      `,
      filename: 'src/routes/example/example.ts',
      errors: [{ messageId: 'redundantAuthenticated', line: 4 }],
    },
  ],
})

ruleTester.run('route-primitives', routePrimitives, {
  valid: [
    {
      name: 'declarative default sort',
      code: `
        import { defineScope, list } from '@southneuhof/sprindle'
        import { users } from './users.table'
        defineScope({ read: { defaultSort: { column: users.name, order: 'asc' } } })
        list({ before: () => ({}) })
      `,
      filename: 'src/routes/example/example.ts',
    },
    {
      name: 'list enrich and detail response parsing',
      code: `
        import { detail, list } from '@southneuhof/sprindle'
        list({ enrich: (rows) => rows })
        detail({ authorize: [], after: async (args) => args.response.json() })
      `,
      filename: 'src/routes/example/example.ts',
    },
    {
      name: 'typed custom response',
      code: `
        function action(c) { return c.json({ data: [] }) }
      `,
      filename: 'src/routes/example/example.ts',
    },
    {
      name: 'unrelated list and create functions',
      code: `
        function list(options) { return options }
        function create(options) { return options }
        list({ before: () => { query.sort ??= 'name' } })
        create({})
      `,
      filename: 'src/routes/example/example.ts',
    },
    {
      name: 'route-looking code outside route files',
      code: `
        import { list } from '@southneuhof/sprindle'
        list({ before: () => { query.sort ??= 'name' }, after: (args) => args.response.json() })
        async function action(c) { return c.req.json() }
      `,
      filename: 'scripts/example.mjs',
    },
  ],
  invalid: [
    {
      name: 'direct request JSON parsing',
      code: `
        async function action(c) { return c.req.json() }
      `,
      filename: 'src/routes/example/example.ts',
      errors: [{ messageId: 'requestJson', line: 2 }],
    },
    {
      name: 'imperative default sort in list before',
      code: `
        import { list } from '@southneuhof/sprindle'
        list({ before: () => { query.sort ??= 'name' } })
      `,
      filename: 'src/routes/example/example.ts',
      errors: [{ messageId: 'imperativeDefaultSort', line: 3 }],
    },
    {
      name: 'list after response parsing',
      code: `
        import { list as makeList } from '@southneuhof/sprindle'
        makeList({ after: async (args) => args.response.json() })
      `,
      filename: 'src/routes/example/example.ts',
      errors: [{ messageId: 'listResponseJson', line: 3 }],
    },
  ],
})

# Web application architecture

## API boundary

Configure the OpenAPI 3.1 source in [carta.api.json](../../apps/web/carta.api.json).
Follow the [wire protocol](carta-wire-protocol.md) to generate client types,
runtime schemas, and permissions in `apps/web/src/api`. Edit the backend source
and regenerate when the contract changes.

| Work | `@/framework/api` |
|---|---|
| Load a collection | `api.collection(path)` |
| Load a record | `api.record(path)` |
| Call a typed operation | `api.call(method, path, options)` |
| Download a GET response as a `Blob` | `api.download(path, options)` |
| Handle an uncertain write outcome | `api.mutate(method, path)(options)` |
| Parse a request body | `api.bodySchema(method, path)` |
| Parse a record or infer its type | `api.recordSchema(path)` |
| Read a permission code | `api.permission(method, path)` |
| Check a form's parsed output | `ApiBody<Method, Path>` |

File routes own page placement and workflow state. Follow [file routing](file-routing.md).
Use the protected operation's method and path for `routeAccess.ts`. The
auth adapter reads `/me` for the current user.

## Resources

Follow the [users resource](../../apps/web/src/routes/%28authenticated%29/settings/users/users.resource.ts).
Use one `defineResource` with a `key`, `identity`, and shared `fields`.
Operations select fields and can override their presentation.

- `list` owns `load`, `columns`, and optional `querySchema`. Extend `collectionQueryFields` for filters and allowed sort keys.
- `detail` owns `load` and `fields`. Use `sections` for groups.
- `create` and `update` own `schema`, `fields`, and `submit`. Update also needs `load` and can use `toDraft`.
- `delete.run` receives the selected record. Use `actions` for commands.

Install `FrameworkPlugin` once. Give sources canonical cache keys and use
`invalidates` for affected resources. Check `command.withContext({ record })`
and `command.can(...)` with server `allowedOperations`. The server owns access.
Use [web surfaces](../../.agents/skills/web-ui-surfaces/SKILL.md) for standard
views and custom sources.

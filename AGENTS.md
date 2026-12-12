# Agent rules

- Use ASD-STE100 Simplified Technical English. Write no comments in code implementations.
- Prefer existing code and keep changes minimal and in scope. Every new file or abstraction must justify itself. Preserve unrelated work.
- Validate data only at external boundaries (HTTP/RPC payloads, Zod user input, browser storage, and dynamic runtime permissions). Trust TypeScript for typed configs and component props.
- Use standard TypeScript interfaces and generics. Do not add custom conditional-type error-brand wrappers.
- Keep code flat and smaller when simplifying. Delete dead logic, collapse branches, and use dependency features instead of forwarding wrappers.
- Justify every test with observable behavior. Tautological tests are banned. Never cast typed APIs with `as any` or `as never` solely to assert throws on type-invalid input.
- Use [$verify-carta-module](.agents/skills/verify-carta-module/SKILL.md) to select module proof and [$test-audit](.agents/skills/test-audit/SKILL.md) before writing, changing, or reviewing tests.
- Follow the [Carta HTTP wire protocol](docs/architecture/carta-wire-protocol.md). Generate web types from OpenAPI 3.1.
- Implement the current contract. Add compatibility aliases or wrappers only when explicitly requested.
- Change framework packages only when the user request explicitly includes them. Keep unsupported behavior local.
- Follow the [upstream update procedure](docs/framework-sync.md#update-carta-packages-in-a-project) for package pulls, local work protection, conflict resolution, and required checks.
- Use [$carta-audit](.agents/skills/carta-audit/SKILL.md) for Sprindle and Loom framework audits.
- Before implementing or reviewing a module (including from `plans/*/design.md`), read [$carta-module-development](.agents/skills/carta-module-development/SKILL.md). Use [$carta-module-design](.agents/skills/carta-module-design/SKILL.md) for initial designs or material contract revisions.
- Before changing `apps/api`, read [$api-conventions](.agents/skills/api-conventions/SKILL.md).
- Before changing `apps/web` routes, resources, forms, or pages, read [$web-ui-surfaces](.agents/skills/web-ui-surfaces/SKILL.md) and [DESIGN.md](DESIGN.md).
- Read the [resource architecture guide](docs/resource_system_overhaul/ARCHITECTURE.md) only when changing `packages/loom` resource internals or `scripts/check-surface-architecture.mjs`. For application modules, use [$web-ui-surfaces](.agents/skills/web-ui-surfaces/SKILL.md) and [packages/loom/CATALOG.md](packages/loom/CATALOG.md).
- Report failed checks, blocked work, and unverified results.

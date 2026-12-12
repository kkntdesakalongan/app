---
name: carta-module-development
description: Implement, extend, or review Carta modules across API, data, and web from an approved design or task request.
---

# Carta module delivery

Respect user-specified source restrictions and reuse completed discovery. Use [$carta-module-design](../carta-module-design/SKILL.md#classify-the-task) to classify the request or revise material contract decisions. End surveys, plans, and reviews with the requested artifact or findings. Keep an execution plan beside the design only when the task needs one.

1. **Ground and load rules.** Inspect the current diff and any saved work. If an approved `plans/<module>/design.md` exists, mark `Implementation: In progress`. Read each applicable skill once:
   - [$api-conventions](../api-conventions/SKILL.md) for API routes, data, and access.
   - [$web-ui-surfaces](../web-ui-surfaces/SKILL.md) and [DESIGN.md](../../../DESIGN.md) for web pages, resources, and layout.
   - [$build-resource-form](../build-resource-form/SKILL.md) for forms and file inputs.
   - [$verify-carta-module](../verify-carta-module/SKILL.md) to select verification proof.
2. **Build the API and contract.** Implement in dependency order: `*.table.ts`, Drizzle migrations, seed scripts, permissions in `src/authorization/catalog.ts`, and Sprindle routes. Run `pnpm module:sync --generate <name>` for a new migration (or `pnpm module:sync --db` after seed/migration edits, `pnpm module:sync` for contract-only edits) to apply dev and test migrations, run seeds, build OpenAPI, and sync web API and route types in one command. Done when `module:sync` passes and generated web types match the API.
3. **Build the web surface.** Add the web resource, views, and routes. Register route access in `apps/web/src/framework/routeAccess.ts` and navigation entries in `apps/web/src/manifest/navigation.ts`. Keep unsupported framework behavior local and note any gaps. Done when all target routes compile and wire to the generated API client.
4. **Verify code and contracts.** Use `pnpm verify:module --scope api --fast` or `pnpm verify:module --scope web --fast` during edits. Run `pnpm verify:module` once after all edits finish. Done when every gate in `verify:module` passes.
5. **Run browser proof and close out.** Run `pnpm verify:ui` for selected visual or client-interaction proof. Mark the module design `Implementation: Current` only after both code and browser proof pass. Report delivered behavior, setup or seed changes, checks run, and any remaining gaps.

---
name: verify-carta-module
description: Exclude low-value application tests and verify selected business outcomes and critical failures.
---

# Module verification

## Exclude module tests

| Excluded purpose | Examples |
|---|---|
| Basic schemas and inventories | Required text, bounds, nulls, enum acceptance, dates, field or export lists |
| Pass-through transport and payloads | URL, method, copied values, display-field omission, request counts |
| Standard assets and forms | Metadata, retained IDs, required state, draft retention, duplicate clicks |
| Standard request lifecycle | Retry, cancellation, stale responses, refresh, navigation, invalidation |
| Standard presentation and aliases | Labels, DOM order, colors, ordinary mobile states, constants |

Classify by purpose even when code is custom. Preserve tests for business security, ownership, calculations, workflow rules, and explicit acceptance cases.

## Select proof

| Changed behavior | Proof |
|---|---|
| Standard CRUD and declarations | Lint, types, and configuration review |
| HTTP contract and operation permission | Build OpenAPI, sync web, check changed route or access |
| Business write, query, scope, or side effect | API test with real database and distinguishing fixtures |
| Business calculation or decision | Focused unit test at the cheapest reliable boundary |
| Custom visual state or client journey | Rendered browser proof when lower layers cannot establish it |
| External integration | Current provider evidence or authorized bounded live proof |

- Reuse existing owner tests and shared policy proof; add cases only for distinct risks.
- Apply [$test-audit](../test-audit/SKILL.md) to all test changes. Use production entry points, mock only external systems at existing boundaries, and verify persistence with a fresh read.
- Record selected outcomes, failures, and gaps in the delivery report. Keep selected assertions when a prerequisite is missing rather than weakening them.

## Execute

- Preflight: `pnpm module:preflight -- --needs api,web,test` (add `,storage` only for S3 storage checks).
- Inner loop: `pnpm verify:module --scope api --fast` or `pnpm verify:module --scope web --fast`. Narrow tests with `--api-test <path>` or `--web-test <path>`, or skip unrelated suites with `--skip-api-test` / `--skip-web-unit`.
- Format web files with `pnpm format`.
- Recover an out-of-sync disposable test database with `pnpm --filter @southneuhof/api db:refresh:test` (guards target, drops tables, migrates, and seeds).
- Final gate: run `pnpm verify:module` once after edits finish. Inspect step logs under `.local/verification/verify-module/`.
- Run database-sharing and browser commands serially. Repeat affected checks after fixes.

## Browser proof

- Run `pnpm verify:ui --config <path.json>` with local configs under `.local/`. Set `startServers: true` to manage owned servers, or pass `webUrl` and `apiUrl`. Owned API servers use `apps/api/.env`; use an isolated target for writes (including with `--preview`).
- Configure `login: { email, password }` and `routes: [{ name, path, auth?, waitFor?, selector?, click? }]`. Set `auth: false` for public routes or pass per-route credentials. `click` accepts one selector or an ordered array. Default capture is desktop light (`1440px`); set `themes` for dark proof and `timeout >= 30000` for cold Vite loads.
- Add a 20-30 line `--script <path.mjs>` only for client interactions that types, API tests, and route clicks cannot prove. Export `default async function ({ browser, newContext, loginContext, webUrl, apiUrl, outDir, assertPageClean })`, navigate to the web origin before touching storage, and call `await assertPageClean(page)`.
- Use `--skip-captures` during workflow debugging to rerun only `--script`. `verify:ui` sets `reducedMotion: 'reduce'` on contexts by default; override with `reducedMotion: 'no-preference'` when verifying motion behavior.
- Inspect `report.json` and `contact-sheet.png` (or the single PNG for one capture). Re-capture only changed routes with `--routes`.
- Run maintained E2E specs only against an authorized isolated target because their fixtures reset the database and clear the storage bucket. Keep evidence under `.local/verification/` without secrets and clean up owned processes and fixtures.

---
name: api-conventions
description: Build or review Carta API routes, scopes, entities, permissions, and transactions.
---

# API conventions

Carta API uses Hono, Sprindle, and Drizzle. Use the [wire protocol](../../../docs/architecture/carta-wire-protocol.md) for HTTP contracts, the [Sprindle catalog](../../../packages/sprindle/CATALOG.md) for exports, and the [Sprindle reference](../../../packages/sprindle/docs/reference.md) for options and request lifecycle.

## Routes and operations

- Place public routes with an explicit product need directly under `src/routes/`. The root scope resolves optional identity; routes under `src/routes/(authenticated)/` require a signed-in session.
- Use `+scope.ts` for inherited entity, access, and hooks. Export `GET`, `POST`, `PATCH`, `PUT`, or `DELETE` from `+server.ts`. Route tooling generates the manifest; check URLs, scope inheritance, and callers after moving files.
- Keep each module's tables, schemas, and entities together. Import foreign-key tables from their owning modules and register each entity-owning module with its domain.
- Use `defineEntity` with table-derived `create`, `update`, and `select` schemas, and bind the entity in its scope. Reuse a related entity's `schemas.select` for Drizzle relations; use a separate response schema for derived nested objects. Reuse `optionalText` for nullable text.
- Enable only needed operations. Prefer declarative scope `read` and `list({ query: { enumFilters, ... } })` options over custom persistence. Use `detail({ run })` for joins or child records, and `create`, `update`, or `deleteRoute` for standard writes.
- Use `defineRoute({ input, query, params, response, meta: { permission } })` for custom contracts. Set the public `response` schema (and `response.contentType` for non-JSON responses returned via Hono), let Sprindle parse inputs once, and return only authorized public fields.
- In custom `run` handlers, apply `state.where` to reads, writes, and list totals, and apply `state.values` after client input. Batch list enrichment because scope `enrich` runs per record.

## Writes, locks, and migrations

- Keep transactions inside the owning route; extract shared write helpers only when multiple production callers need them. Enforce invariants in PostgreSQL constraints and derive ownership and audit fields from server identity.
- Lock rows with `FOR UPDATE` for mutable state transitions and balance or capacity writes, including liveness and scope in the predicate. Use `pg_advisory_xact_lock` for hierarchy writes. Check state and permissions inside the lock and return HTTP 409 via `HttpError` for stale or conflicting state.
- `create-app.ts` applies `dataWrite: auditStamp()` to canonical `create` and `update` routes. Supply audit fields explicitly on custom writes and preserve audit nullability and foreign keys.
- `softDeleteRoute` has no scope option; use an atomic scoped soft-delete predicate when access scope applies.
- Export each `pgTable` and `pgEnum` once in an owning `*.table.ts` under `src/routes` for Drizzle Kit. Review generated SQL against existing rows, verify the target database, preserve applied migrations, and stop writes on schema or history mismatch. Seed with stable keys so repeat runs are idempotent and preserve unrelated rows.

## Public values, selections, and storage

- Use `selectionValues(exactItemSchema)` from `src/schema.ts` for exact selection objects and `selectionQuery` for JSON query parameters. Resolve identity, membership, and current labels on the server, and verify access independently of picker filters.
- Use `storedAssetSchema`, `storedAssetInput`, `uploadKey`, and `src/storage/assets.ts` helpers (`z.input` for wire payloads, `z.output` for persistence). Keep signed URLs out of stored identity; the product owns retention and object deletion.
- Use `src/storage/s3.ts` for object storage. For multipart uploads, use `readMultipart`, `withUploadedObjects`, and `streamStoredObject` from `src/storage/uploads.ts` for magic-byte validation, failure cleanup, and `nosniff`. Database rollback does not undo storage writes.
- Accept local import files as explicit JSON text or multipart bytes validated at the server boundary. See [$build-resource-form](../build-resource-form/SKILL.md#files) for client file inputs.

## Review checklist

- Confirm every write and read enforces route permission, record scope, and database constraints.
- Confirm OpenAPI (`contract:build`) reflects all route contracts and `api:sync` updates web types cleanly.
- Use [$verify-carta-module](../verify-carta-module/SKILL.md) to select database and route proof.

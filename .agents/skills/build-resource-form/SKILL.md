---
name: build-resource-form
description: Build or review Carta forms, value conversion, relation sources, and submission.
---

# Build resource forms

Use [DESIGN.md](../../../DESIGN.md#actions-and-forms) for layout, the [Loom catalog](../../../packages/loom/CATALOG.md) for renderers and props, and [web architecture](../../../docs/architecture/web-application-architecture.md) for API transport.

## Schema and draft session

- Use `z.strictObject(...)`, `.strict()`, or `api.bodySchema(method, path)` for every `defineForm`, resource `create`, and resource `update` object schema (`z` from `zod/v4`). Loom throws `FORM_SCHEMA_INPUT_UNSUPPORTED` if an object schema allows unknown keys.
- Define shared fields on `defineResource`, then select ordered fields per operation with `schema` and `submit`. On `update`, provide `load` and `toDraft` to map the loaded record into schema input. Extend HTTP schemas for UI-only controls while keeping parsed output compatible with `ApiBody`.
- Drafts, loaders, defaults, and input models use schema input; transforms may reshape parsed output for `submit`. Use paired `read`/`write` bindings when one control edits multiple keys. Point validation issues at editable input paths and enforce business rules on the server too.
- `FormDraft<TInput>` permits absent or `undefined` unset keys and explicit `null` clears (subject to schema nullability). `initialData` overrides `initialValue`; pass a zero-argument factory for session-time defaults. Form clones mutable defaults; update via setters using detached read-only snapshots.
- Configure each field as a plain object (static) or `(ctx) => ({ ... })` (dynamic from typed context and draft). Set `span`, `visible`, and conditional `required` on the field and pair conditional requirements with `.superRefine()`. Ordinary requiredness comes from the schema (including `z.preprocess`). Use `props.disabled` and `behavior.derived` for computed values.
- Group fields with `sections: [{ title, description?, fields }]`; empty hidden sections collapse. Every field declares a `renderer` and flat `props` (schema metadata supplies neither).

## Renderers and relations

- Relation choices: use `LookupInput` (`renderer: 'lookup'`, `props: { source: { key, operation, scope?, load }, table, pick, view }`), `SelectInput` with `data` for static choices, or `CheckboxGroupInput` for short relation lists.
- Keep stored IDs separate from display labels. Load options from authorized owner sources with current API labels; hydrate selected IDs outside the current lookup page on edit, distinguish retaining inactive selections from choosing new ones, and validate identity, membership, and state on the server.
- Dates and tags: use `DateInput` (`renderer: 'date'`, `props: { withTimePicker: true }` for date-time; models a string — convert explicitly when needed), `DateRangeInput` (`renderer: 'daterange'`), and `TagInput` (`renderer: 'tag'`).
- Editable row arrays: use `TableInput` (`renderer: 'table'`). Inline mode (`mode: 'inline'`) takes `createRow` and `fields` (no `table`, `form`, or `toDraft`); dialog mode takes `table`, a submit-free row `form`, and `toDraft`. Render computed columns with `kind: 'display'` (`read`, `format`, `align`) or `#cell:<key>` with a disabled Loom control.
- Opt-in inputs: import from `@southneuhof/loom/inputs/*`, register their renderer maps in `FrameworkPlugin` under `renderers.form`, and declare required peers in `apps/web/package.json` (`tinymce`, `@tinymce/tinymce-vue`, `@vuepic/vue-datepicker`, `leaflet`, or `vue3-google-map`).
- Custom field slots: use `Form` slot `#input:<key>` with `{ value, setValue, error, disabled, field, controlBindings }`. Bind `controlBindings` to native or custom focusable controls; for Loom inputs pass `disabled`, `field.required`, and `error` directly (plus `field.key` as `field` for inline `TableInput`). Form owns the label, error, help text, and span.
- Reusable custom renderers: augment `FormRendererComponents` from `@southneuhof/loom/renderers`, register the matching key, preserve Vue model and accessibility bindings, and keep form and display registries separate.

## Files

- Asset mode (default): use `FileInput` or `ImageInput` (or `CameraInput` / `DrawingCanvas` from `@southneuhof/loom/inputs/media`) without `mode` for canonical `AssetValue` (`null` when empty, or an array when `multi: true`). Register `adapters.assets` once in `FrameworkPlugin`. In `FileComponent`, `ImagePreview`, and `ImagePreviewMulti`, pass either URL props or `asset`/`assets`.
- Set `maxSize` in megabytes (MB) for `FileInput` and `ImageInput`, not bytes.
- Local file mode: set `mode: 'file'` for raw `File` objects (`File[]` with `multi: true`) with no storage adapter. Read bytes and assemble the request payload inside `submit`; enforce client file limits and server text or payload limits separately.
- Hooks: `transform(file, { signal })` returns a `File` in either mode (both raw and transformed files are validated). Custom asset `upload(file, { destination, signal, onProgress })` returns `AssetValue`. Pending transforms and uploads block submit.

## Submission and dialogs

- Bind standalone `defineForm` definitions via `v-bind` on `Form` or `DialogForm`, or `:form` on standalone `FormView`. Set `defaultTo` or `backTo` to `false` to disable automatic navigation, and use `beforeSubmit` for page-specific confirmation.
- For secondary submit actions, call `submit({ run, confirm: { title, message } })` while preserving permission checks and invalidation. `FormView` reads `submitLabel` and `submittingLabel` from the operation or form; its `#actions` slot provides `submit`, `reset`, `refresh`, `submitting`, `submitPending`, `postWriteError`, `validating`, `dirty`, and `inputPending`, and its ref exposes `draft` and `validate`.
- Key each `DialogForm` by record identity. Let its trigger own open state unless an external control requires `v-model:open`. It forwards `Form` props, events, slots, methods, and native attributes while applying `class` and `style` to the dialog. Failed submission preserves draft; successful submission closes the dialog before emitting `submitted` with the write result.
- Emit `validation:error` for invalid local text and `undefined` to clear it; active errors block submit. Save validates the latest settled draft and deduplicates repeated clicks.
- Keep writes in `submit` and trigger extra refreshes from `submitted`. Report stale data if post-write refresh fails, keep pending outcomes scoped to the originating session after navigation or close, and allow refresh retry without repeating the write.

Use [$api-conventions](../api-conventions/SKILL.md) for backend changes and [$verify-carta-module](../verify-carta-module/SKILL.md) to select proof.

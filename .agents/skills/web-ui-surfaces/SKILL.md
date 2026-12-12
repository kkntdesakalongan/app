---
name: web-ui-surfaces
description: Build or review Carta web pages, Loom resources and views, filters, dialogs, routes, and navigation.
---

# Web UI surfaces

Read [DESIGN.md](../../../DESIGN.md) for layout and visual rules. Follow the [users resource](../../../apps/web/src/routes/%28authenticated%29/settings/users/users.resource.ts) as the standard template, [web architecture](../../../docs/architecture/web-application-architecture.md) for API transport, and [file routing](../../../docs/architecture/file-routing.md) for routes and access.

- Import M3 controls from `@southneuhof/loom-m3-vue`; check its [installed catalog](../../../apps/web/node_modules/@southneuhof/loom-m3-vue/CATALOG.md).
- Import views, inputs, `Icon`, `StatusChip`, `Loader`, `DialogForm`, `ConfirmationDialog`, `ViewTabs`, `TreeTable`, and `TableInput` from `@southneuhof/loom`; check the [Loom catalog](../../../packages/loom/CATALOG.md).

## Choose surfaces

- Define one `defineResource` with shared fields, loaders, and writes, and pass it to the highest-level view. Standard views own loading, error, and empty states; use slots for domain layout.
- List: `<ListView :resource="res" :filters="filters" />` with `load`, `columns`, and optional `querySchema` on `list`.
- Detail: `<DetailView :resource="res" :id="id" />` with one card and `sections`. Use `#title` and `#description` for record-derived headers, and put `#controls` after automatic actions with the primary `filled` action last.
- Form: `<FormView :resource="res" mode="create" />` or `mode="edit" :id="id"`. Use `<Form v-bind="form" />` with `defineForm` for standalone forms. See [$build-resource-form](../build-resource-form/SKILL.md).
- Overlays: `DialogForm` for contextual edits, `ConfirmationDialog` for yes/no actions, `Dialog` for reference data or batch previews, and `Sheet` for side inspection beside a list.
- Tabs: `ViewTabs` with parent-owned string `v-model` for local view switches (reuses loader and query) or `RoutedTabItem` for child routes. Use M3 `Tabs`, `TabsList`, `TabsTrigger`, and `TabsContent` for compound local tabs.
- Maps and charts: import `LocationInput` from `@southneuhof/loom/inputs/location` with location operations (`map-provider="openstreetmap"` when needed). Compose read-only maps and `chart.js` charts inside M3 `Card`s.

## Collections and tables

- `#collection` receives ready, non-empty `records`, `rowActions`, and collection controls. Render `<component :is="rowActions" :record="record" />` inside cards. Keep the outer card by default; `body-variant="plain"` removes it.
- Action slots: `#create-action` replaces Create; `#resource-action` follows Create (and renders even without Create); `#row-actions` adds extra row actions; `#row-actions-view`, `#row-actions-edit`, and `#row-actions-delete` replace individual defaults.
- Totals: use `list.footerRows` with row keys and `cells` keyed by column (`{ text }`) or one `fullWidth` cell.
- Exports: use `exports.list` for snapshot `xlsx`/`pdf` exports or server downloads via `{ permission, formats: [], downloads: [{ label, run }] }`. `ListView` handles permission checks, active query, pending state, and errors.
- `TreeTable` takes nested root rows with descendants in `children` (nest flat rows in the API or loader). Key props: `rowKey`, `children`, `treeColumn`, `expandedKeys`/`defaultExpandedKeys`, `subtreeFooterRows` (rendered after each subtree's last visible descendant), and `footerRows`. Set a column renderer on `treeColumn` to preserve indentation and expansion; use `#tree-cell` only for full cell replacement.
- Keep `defineTable.columns` and `defineDetail.fields` independent and share field configs by spread. `read` receives `(record, context)` (not `{ record }`). Format dates and structured values explicitly and show relation names.
- For custom tables or non-CRUD workspaces, use `Table` with an explicit `source` and definition, `useCollection`, or `useRecord`.

## Filters and query state

- Configure `ListFilters` with `{ schema, fields, defaults, queryKeys, toDraft, inlineKeys? }` (`z` from `zod/v4`) on `<ListView :filters="filters" />`. Declare every key set or cleared, omit `page`, and validate raw URL values inside `toDraft`. `ListView` renders all non-inline fields in its built-in toolbar filter popover, so do not hand-roll a `Popover` or bypass `:filters` with manual `:query` on `ListView`.
- Use `#inline-filters` (`{ field, draft, setValue }`) only for compact inline controls (such as status chips or a `Table` / `Cards` `ViewTabs`) and list their field keys in `filters.inlineKeys` so they stay out of the built-in popover (which hides automatically when all fields are inline). Keep inline controls label-free and compact (`field(key).input` omits `label` and supplies `placeholder` and `aria-label`).
- Omit `:query` on `ListView` so it owns namespaced URL state and browser Back restoration; pass `:query` and `@update:query` only when an ancestor must own query state externally.
- For single-select filter chips, use M3 `ChipGroup selection="single"` with `Chip variant="filter"` and string values. Clicking the active chip clears it; for a required selection, initialize the parent ref and ignore empty updates. Use `selection="multiple"` for array values.

## M3 controls

- Set `ariaLabel` (`:ariaLabel` for dynamic values, not `aria-label`) on `IconButton` and `SearchBar`. Use `Button tone="error"` for destructive actions.
- Compose `Dialog`, `Sheet`, `Popover`, `Menu`, and `Tooltip` with their trigger and content parts, using `v-model:open` for controlled visibility and `*Trigger as-child` to wrap controls. `Dialog`, `Sheet`, and `Popover` expose `close`; use `@select` on `MenuItem` and wrap `Tooltip` in `TooltipProvider`.
- Structure dialogs with `DialogHeader`, `DialogTitle`, `DialogDescription`, and `DialogFooter` inside `DialogContent`. Structure sheets with `SheetHeader`, a scrollable `flex-1 overflow-y-auto px-6 py-3` body, and `SheetFooter` inside `SheetContent`.
- `ListItem` defaults to `div`. For selectable queue rows, set `as="button"` and `:selected` (omit explicit `type` and `aria-pressed` under `checkUnknownProps`). Use the default slot for the headline and `#overline`, `#supporting`, `#leading`, and `#trailing` for secondary content.
- Frame flat queue lists in `Card variant="outlined" class="bg-surface-container divide-y divide-outline-variant p-0"` and borderless inner cards in `Card variant="filled" class="bg-surface-container-high p-4 gap-4"`.

## Commands and refresh

- Call `useResource(resource)` in setup and `command.withContext({ record })` for row commands.
- `command.can(...)` combines action permission with server `allowedOperations` (when present, omitted actions are hidden); `visible` callbacks receive `({ record, access })`. Keep list-only commands off detail pages and collection-only commands off rows; list and create need no record gate.
- Use `invalidates: ['other-key']` for cross-resource writes and `api.mutate` for writes with uncertain outcomes. `delete.run` receives the record.

## Prototype adaptation and proof

- When adapting a prototype, trace entry, actions, return paths, cancellation, hierarchy, and feedback against running code or source. Mark inferred intent and treat material interaction changes as design work.
- Trace each changed view to its loader, write, access check, and cache refresh, then select and run browser proof through [$verify-carta-module](../verify-carta-module/SKILL.md).

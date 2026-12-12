---
name: carta-module-design
description: Survey modules and prepare initial designs or material contract revisions for approval.
---

# Carta module design

## Classify the task

| Request | Action |
|---|---|
| Survey | Report findings. Write a design only if requested. |
| New module or independent workflow | Write an initial design for approval. |
| Material change to behavior, data, permissions, or API | Revise affected design decisions for approval. |
| Maintenance within the current contract | Deliver within current authorization using existing decisions. |

## Discover

- Respect user-specified source restrictions through discovery, delivery, and handoff. Ground decisions in permitted source and current runtime behavior.
- Use [CONTEXT.md](../../../CONTEXT.md) for shared module terms.
- Separate verified observations, proposals, assumptions, and explicit exclusions.
- Ask the user only about unresolved choices that change behavior, access, stored data, or scope. State the consequence and your recommendation.
- Resolve routine implementation choices from existing repo conventions and contracts without blocking on the user. End a survey with concrete findings.

## Write and approve

- Use the [design template](assets/design-template.md) at `plans/<module>/design.md` and revise existing designs in place.
- Reference schemas for standard fields and the [wire protocol](../../../docs/architecture/carta-wire-protocol.md) for HTTP envelopes. Record non-standard rules, ownership, access, side effects, and workflow branches by trigger, result, and next step. Keep execution notes and changelog history outside `design.md`.
- Check technical feasibility and write authority before proposing a design. Read [DESIGN.md](../../../DESIGN.md) and [$web-ui-surfaces](../web-ui-surfaces/SKILL.md) before designing web surfaces.
- Status rules: a design starts `Design: Draft` and becomes `Design: Approved` only on explicit user approval. `Implementation` is `Not started`, `In progress`, `Current`, or `Needs update`. Material changes revert `Design` to `Draft` and existing delivery to `Needs update`; wording edits preserve status.
- After explicit approval, follow [$carta-module-development](../carta-module-development/SKILL.md) for delivery.

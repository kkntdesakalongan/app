---
name: domain-modeling
description: Define Carta application terms in CONTEXT.md or record a consequential domain decision in an ADR.
---

# Domain modeling

1. **Ground the term or decision.** Read [CONTEXT.md](../../../CONTEXT.md) (and `CONTEXT-MAP.md` if present). Compare user examples, current behavior, requested rules, and owning code. Resolve meaning with concrete cases; ask the user only when a product rule changes.
2. **Update the glossary.** Add confirmed domain terms to `CONTEXT.md` as a term and concise definition, noting ambiguous synonyms to avoid. Group by domain only when clarity improves. Use a single root glossary for one bounded context; for multiple contexts, link each glossary and document shared terms or events in `CONTEXT-MAP.md`. Done when every changed term has one clear definition.
3. **Write an ADR when warranted.** Record agreed trade-offs that are costly to reverse or surprising without context under `docs/adr/NNNN-slug.md` (creating `docs/adr/` if needed). Include title, context, decision, and reason; add status, alternatives, or consequences only when they aid future decisions. Done when the decision has an identifiable authority.

Keep module business rules and approval inside `plans/<module>/design.md`, and keep ordinary implementation choices with their owning code. Report any unresolved domain conflicts.

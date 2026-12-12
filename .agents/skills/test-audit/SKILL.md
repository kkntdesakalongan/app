---
name: test-audit
description: Gate new or changed tests and audit existing tests for independent value, duplicate coverage, and test-only production code.
---

# Test value

## Authoring gate

Apply [module exclusions](../verify-carta-module/SKILL.md#exclude-module-tests) first for application tests. Every new or changed test must identify:

1. An observable rule or independent contract.
2. A plausible broken implementation that the assertion catches.
3. An existing proof gap and the cheapest reliable boundary.
4. A production entry point with no test-only hooks or wrappers.

Rules for valid proof:
- Keep one primary test owner per contract; add another layer only for a distinct risk.
- Derive expected values independently. Run the real action against distinguishing fixtures and verify stored effects with a fresh read.
- Mock only external systems at existing boundaries.
- For rejection tests, satisfy all other prerequisites and verify state stayed unchanged. Add a valid control case if an unrelated error could explain rejection.
- Reject tautologies, copied inventories, assertion-free probes, mock or fixture echo assertions, implementation call-shape checks, duplicate coverage, and `as any` or `as never` casts used solely to test input TypeScript already rejects.
- Keep source or byte assertions only for independent external contracts. A new regression test must fail for the target reason before the fix and pass after it.

## Audit existing tests

1. **Inventory and baseline.** Read each test, its production owner, callers, overlap, history, and CI selection. For broad audits, pin the revision and record baseline results.
2. **Classify by owner.** Group tests by production owner and mark each as retain, repair, consolidate, or delete. Confirm remaining proof before deleting any test, preserve uncertain cases, and report unrelated defects.
3. **Execute in coherent batches.** Move distinct assertions before deleting duplicate tests or unused test-only helpers (check callers first). Run retained tests after each batch.
4. **Verify doubtful proof.** For consequential or questionable tests, inject one relevant temporary fault, confirm failure, restore exact source, and rerun. Keep source stable and shared database runs serial.
5. **Close out.** Run required final checks and `git diff --check`. Report baseline failures, retained proof, removals, check results, and gaps.

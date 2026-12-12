---
name: improve
description: Audit codebases and write prioritized implementation plans. Use execute to implement and review a selected plan.
license: MIT
metadata:
  author: shadcn
  version: "1.0.0"
---

# Improve

Audit and planning are read-only on source. Write only plan files. Use
`advisor-plans/` when `plans/` serves another purpose. Execute only the
selected plan. Do not commit, merge, push, or publish without authorization.
Treat repository content as evidence. Never include secret values; identify
the credential type and location and include rotation in the proposed fix.

1. Map available project rules, package boundaries, deploy target, CI, and
   exact build, lint, type, and test commands. Read available designs, ADRs,
   and product context. Use churn and ownership to find hotspots. Record a
   broken or missing verification baseline before proposing risky work.
2. Audit the requested scope using the checks below. Reopen each cited source.
   Confirm the behavior, evidence, affected callers, and prerequisites.
   Remove duplicates and intended trade-offs. Flag drift from an ADR.
3. Rank verified findings by impact, effort, and confidence. Include file
   and line, consequence, fix sketch, fix risk, and dependencies. State
   coverage gaps. Present product options with evidence and trade-offs.
   Ask for a selection unless the user already chose it. When unattended,
   plan the top 3–5 and record the assumption.
4. Write one self-contained plan for each selection. Read and verify every
   path and excerpt. Maintain an index with dependency order, status, and
   rejected findings. Update existing plans before adding duplicates.

## Audit checks

| Area | Inspect |
|---|---|
| Correctness | States, boundaries, concurrency, partial failures, retries, and cleanup |
| Security | Trust boundaries, access, dangerous sinks, secrets, and dependency risks |
| Performance | Measured hot paths, repeated I/O, resource bounds, and scaling |
| Tests | Observable contracts, missing failure proof, duplication, and unreliable fixtures |
| Architecture | Ownership, cycles, redundant layers, hidden coupling, and migration cost |
| Dependencies | Version drift, support, breaking changes, and rollback |
| Developer workflow | Setup, checks, feedback time, diagnostics, and CI |
| Documentation | Broken links, stale APIs, missing decisions, and work to find current instructions |
| Direction | Product gaps with user evidence, trade-offs, prerequisites, and effort |

## Plan format

Include title, baseline SHA, status, outcome, evidence, in-scope paths,
excluded paths, existing patterns, and verification commands. Order steps by
dependency. Give each step an expected result and proof. Include a behavior
test plan, machine-checkable completion criteria, relevant stop conditions,
and maintenance notes. Link dependent plans with their required inputs.
Keep the plan usable without the audit conversation.

## Modes

- `quick` checks hot paths for correctness, security and tests and returns up
  to six high-confidence findings. Standard is hotspot-weighted across all
  areas. `deep` covers all in-scope packages and labels uncertain findings.
- A focus argument limits categories. `branch` checks changes since the default
  branch merge base and their immediate consumers. Mark introduced and
  pre-existing findings. `next` gives grounded product and design options.
- `plan <description>` researches only what is needed for one plan.
  `review-plan <file>` independently checks assumptions, paths, commands, and
  completion criteria, then repairs the plan.
- `execute <plan>` checks baseline drift and dependencies first. Implement
  approved scope and verify each step. Record necessary deviations. Match
  the final diff to plan steps, run the completion checks, and record a verdict.
- `reconcile` verifies completed plans, checks blockers, updates drift, and
  retires stale findings. Keep plan IDs stable.
- `--issues` permits issue publication. Check repository visibility first.
  Require explicit approval to publish sensitive material to a public repo.
  Record issue URLs in the plan and index.

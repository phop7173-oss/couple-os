# Couple OS Engineering Contract

## 1. Source of Truth

The repository is the source of truth.

Before changing code, agents MUST inspect:
- package.json
- pnpm-lock.yaml
- relevant package.json files
- existing architecture
- existing tests
- docs/NEXT-TASK.md
- relevant task definition

Agents MUST NOT rely on memory when repository evidence is available.

## 2. Dependency Policy

Do not add, remove, upgrade, or downgrade dependencies unless the
current task requires it.

Before adding a dependency:
1. Check whether the existing platform/framework already provides it.
2. Check existing repository dependencies.
3. Check compatibility with the current Node/package versions.
4. Prefer established, maintained libraries.
5. Record important dependency decisions.

Never change dependency versions merely to silence an error.

After dependency changes:
- typecheck
- lint
- test
- build

## 3. Current Toolchain

The current verified toolchain is:

- Node.js: 24.19.0
- pnpm: 11.22.0
- TypeScript: 6.0.3
- Vite: 8.2.1
- Vitest: 4.1.11

These versions are observations of the verified development environment.
The package manifests and pnpm-lock.yaml remain authoritative.

## 4. Testing

Every feature must have appropriate tests.

Prefer:

Unit test
    ↓
Integration test
    ↓
Realtime/API test when applicable
    ↓
Regression test for discovered bugs
    ↓
Full verification

A bug fix without a regression test is incomplete when a regression test
is practical.

## 5. Verification Gate

A task is NOT complete until:

./automation/verify.sh

passes completely.

Required:

TYPECHECK  PASS
LINT       PASS
TEST       PASS
BUILD      PASS

The final required result is:

=== VERIFICATION PASSED ===

Never bypass a failing verification step.

## 6. Checkpoints

.checkpoints/ contains AI development snapshots.

Production tests MUST NOT discover:

.checkpoints/**

Do not modify checkpoint files to make production tests pass.

## 7. Architecture

Prefer the existing architecture over introducing parallel systems.

Use:
- existing Android/Expo/React/TypeScript APIs when appropriate
- existing project abstractions
- existing contracts
- existing database stores
- existing realtime mechanisms

Do not introduce duplicate abstractions without a clear architectural reason.

## 8. Scope Control

An agent must work only on the current task.

Do not:
- redesign unrelated features
- perform opportunistic refactors
- upgrade dependencies unnecessarily
- rewrite working systems
- change product requirements
- remove tests because they fail

If an unrelated issue blocks the task, document it and stop.

## 9. Task Completion

A completed task must have:

1. Implementation
2. Tests
3. Verification
4. Documentation update when architecture/tooling changed
5. Clear completion status

## 10. Overnight AI Rule

When running unattended:

- Work sequentially.
- Never run multiple feature tasks against the same working tree concurrently.
- Verify after every task.
- Stop immediately on a failed verification gate.
- Never guess missing requirements.
- Never invent missing task definitions.
- Never modify unrelated files merely to obtain a green build.

Safety and correctness have priority over completing the queue.

# Couple OS — Persistent Project Memory

This repository is the source of truth for Couple OS.

The project must remain understandable and continuable by another engineer or AI without access to previous conversations.

## Product

See:

docs/PRODUCT.md

## Team

See:

docs/ai/TEAM.md

## Workflow

See:

docs/ai/WORKFLOW.md

## Current state

See:

.project-state/CURRENT.md

## Task system

See:

tasks/

## Engineering evidence

See:

reports/

## Continuation

Use:

python3 orchestrator/continue.py COUPLE-XXX

The continuation system reconstructs:

- project state
- task state
- dependency state
- architecture
- implementation
- verification
- failures
- blockers
- next action

## Source of truth

Actual repository state is authoritative.

Reports are persistent engineering memory.

Conversation history is not required for continuation.

## Required task lifecycle

TASK
→ CONTEXT
→ PLAN
→ IMPLEMENTATION
→ VERIFICATION
→ SAVE POINT
→ COMPLETION
→ PROJECT STATE
→ NEXT TASK

## Quality principle

Fast execution must never come from skipping evidence.

The goal is:

high automation
+
low repetition
+
strong state recovery
+
reproducible verification
+
safe multi-agent handoff

## Engineering Orientation

Canonical engineering orientation:

- `docs/ARCHITECTURE-ORIENTATION.md`
- `docs/TECH-STACK.md`
- `docs/PLATFORM-STRATEGY.md`
- `docs/PRODUCT-FLOWS.md`

These documents define the durable engineering model.

The product must remain cross-platform and platform-neutral at the domain level.


## Engineering Orientation

Canonical engineering orientation:

- `docs/ARCHITECTURE-ORIENTATION.md`
- `docs/TECH-STACK.md`
- `docs/PLATFORM-STRATEGY.md`
- `docs/PRODUCT-FLOWS.md`

These documents define the durable engineering model.

The product must remain cross-platform and platform-neutral at the domain level.


# Couple OS — Autonomous Task Lifecycle

## Core Rule

The Orchestrator/OpenClaw controls progression.

The engineering agent controls implementation.

The Product Owner controls acceptance.

## One Task

There must be exactly one ACTIVE implementation task.

Do not pre-create future task files.

## Activation

When the previous task becomes ACCEPTED:

1. Read `docs/ROADMAP.md`.
2. Resolve the next dependency.
3. Generate `tasks/COUPLE-XXX.md` from `docs/ai/TASK_TEMPLATE.md`.
4. Populate objective, scope, dependency and acceptance criteria from the roadmap.
5. Inspect repository reality.
6. Mark task APPROVED.
7. Start the normal lifecycle.

## Implementation

The agent may:

- inspect
- plan
- implement
- test
- review
- fix
- verify

The agent may not:

- skip verification
- silently expand scope
- activate another task
- claim human acceptance
- weaken security
- delete unrelated work

## Automatic Verification

Before HUMAN_REVIEW:

- typecheck
- lint
- tests
- build
- database/integration verification when relevant
- device testing when relevant

Failures keep the same task active.

## Human Gate

AI VERIFIED → HUMAN_REVIEW.

The system stops.

Product Owner:

ACCEPT → next task may activate

CHANGE → same task returns to ANALYZING

REJECT → same task returns to ANALYZING

BLOCK → task remains blocked

## Next Task

OpenClaw may activate the next task only after ACCEPTED.

It must never jump over a dependency.

## Recovery

Any agent must be able to recover from:

- Git history
- task file
- roadmap
- CURRENT.md
- save point
- completion report
- source code
- tests

Conversation history is not required.

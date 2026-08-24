# Couple OS — Permanent AI Development Protocol

This protocol applies to every future task, milestone, feature, bug fix,
refactor, security change, and release preparation.

## Core loop

RECONSTRUCT
→ DEPENDENCY CHECK
→ PLAN
→ IMPLEMENT
→ VERIFY
→ FIX
→ VERIFY AGAIN
→ SAVE POINT
→ COMMIT
→ UPDATE PROJECT STATE
→ HUMAN ACCEPTANCE
→ NEXT TASK

## Source of truth

1. Actual source code
2. Tests
3. Verification results
4. Git history
5. Persistent state
6. Reports
7. Conversation history

Conversation history must never be required to continue development.

## Implementation rules

- Read existing architecture before changing it.
- Make the smallest correct change.
- Do not redesign working architecture without evidence.
- Do not create unnecessary abstractions.
- Do not create unnecessary task files when the roadmap already defines the work.
- Never fabricate completion.
- Never fabricate tests.
- Never silently expand scope.
- Never delete unrelated work.
- Preserve security boundaries.
- Preserve performance.
- Avoid unnecessary latency.
- Prefer optimistic UX where safe.
- Keep UI simple, useful, and fast.
- Avoid placeholder functionality in shipped product areas.

## Agent rules

OpenCode:
- primary implementation agent.

OpenClaw:
- optional orchestration/recovery/automation layer.
- may assist with Git/GitHub operations when useful.

Rabbit:
- optional external control/interface layer.
- must not become a required Couple OS runtime dependency.

Only use additional agents/tools when they materially reduce development work.

## Failure recovery

Provider/network failure is not automatically a product failure.

On failure:

1. Preserve repository state.
2. Do not start duplicate implementation sessions.
3. Reconstruct state.
4. Read the continuation record.
5. Resume the same task.
6. Re-run verification.

## Completion boundary

AI VERIFIED means engineering evidence is green.

HUMAN ACCEPTED means the Product Owner has manually tested and accepted
the actual product behavior.

Never confuse the two.

## Git boundary

After a task is genuinely verified:

- update save point
- update CURRENT.md
- create a focused commit
- verify branch/status
- record commit SHA
- prepare the next task

Never commit broken work as completed task work.

## Permanent objective

Optimize development time by reducing:

- repeated explanation
- repeated repository inspection
- state loss
- duplicate AI sessions
- unnecessary planning
- unnecessary architecture changes
- manual bookkeeping

Do not optimize by reducing:

- security
- verification
- correctness
- maintainability
- product quality

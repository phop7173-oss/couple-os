# Couple OS — AI Engineering Contract

This repository is the persistent memory of the project.

Any AI agent may join this project without conversation history.

## Mandatory reading

Before doing work:

1. PROJECT.md
2. AGENTS.md
3. docs/PRODUCT.md
4. docs/ai/TEAM.md
5. docs/ai/WORKFLOW.md
6. docs/ai/TASK_CONTRACT.md
7. .project-state/CURRENT.md
8. current task
9. task dependencies
10. latest save point
11. actual source code

## Continuation

When instructed:

Continue COUPLE-XXX

reconstruct the project from repository evidence.

Do not ask the human to explain completed work again.

## Truth hierarchy

Source code > tests > verification > git history > save points > reports > conversation.

## Task lifecycle

TASK
→ CONTEXT
→ PLAN
→ IMPLEMENT
→ VERIFY
→ SAVE POINT
→ COMPLETION
→ CURRENT STATE
→ NEXT TASK

## Every completed task must leave

reports/COUPLE-XXX-COMPLETION.md

## Every active task must have

reports/COUPLE-XXX-save-point.md

## Global project state

.project-state/CURRENT.md

## Never

- fabricate completion
- fabricate tests
- fabricate infrastructure
- silently change architecture
- silently expand scope
- delete unrelated work
- weaken security
- rely on conversation memory when repository evidence exists

## Multi-AI compatibility

ChatGPT
Copilot
Gemini
OpenCode
other coding agents

must all be able to continue from the repository alone.

## Permanent Development Protocol

The canonical reusable development workflow is:

docs/ai/DEVELOPMENT-PROTOCOL.md

Before implementation, follow the protocol.

Useful commands:

./scripts/status.sh
./scripts/continue-task.sh COUPLE-XXX
./scripts/verify-task.sh
./scripts/dev-cycle.sh COUPLE-XXX

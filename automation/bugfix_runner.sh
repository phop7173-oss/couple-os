#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

TASK="${1:?Usage: bugfix_runner.sh tasks/COUPLE-XXX.md}"
TASK_ID="$(basename "$TASK" .md)"

if [[ ! -f "$TASK" ]]; then
  echo "ERROR: Task not found: $TASK"
  exit 2
fi

./automation/task_state.sh "$TASK_ID" BUGFIX_RUNNING

echo "========================================"
echo "CONTROLLED BUGFIX"
echo "========================================"
echo "Task: $TASK_ID"
echo

if ! opencode run \
  --dir "$ROOT" \
  --agent build \
  --auto \
  "Read AGENTS.md and the task file $TASK.

A previous implementation failed verification.

Inspect the repository and identify the actual failure.
Fix ONLY the failure related to this task.

Preserve all working functionality.
Do not redesign unrelated systems.
Do not implement future tasks.
Do not modify product requirements.
Do not commit.
Do not push.
Do not deploy.

When the fix is complete, stop."; then
  ./automation/task_state.sh "$TASK_ID" BUGFIX_FAILED
  exit 20
fi

echo
echo "=== VERIFICATION AFTER BUGFIX ==="

if ./automation/verify.sh; then
  ./automation/checkpoint.sh "$TASK_ID"
  ./automation/task_state.sh "$TASK_ID" AI_VERIFIED

  echo "BUGFIX AI VERIFIED"
  exit 0
fi

./automation/task_state.sh "$TASK_ID" BUGFIX_FAILED
echo "BUGFIX FAILED — development stopped."
exit 20

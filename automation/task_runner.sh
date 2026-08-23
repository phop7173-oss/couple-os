#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

TASK="${1:?Usage: task_runner.sh tasks/COUPLE-XXX.md}"

if [[ ! -f "$TASK" ]]; then
  echo "ERROR: Task not found: $TASK"
  exit 2
fi

TASK_ID="$(basename "$TASK" .md)"

STATE_DIR="$ROOT/.local/task-state"
LOCK_DIR="$ROOT/.local/task-locks/$TASK_ID"
mkdir -p "$STATE_DIR" "$ROOT/.local/task-locks"

STATE_FILE="$STATE_DIR/$TASK_ID.state"

# Recover a stale RUNNING state only when there is no active lock.
if [[ -f "$STATE_FILE" ]] &&
   [[ "$(cat "$STATE_FILE")" == "RUNNING" ]] &&
   [[ ! -d "$LOCK_DIR" ]]; then
  echo "STALE RUNNING STATE DETECTED: $TASK_ID"
  echo "Resetting safely to READY."
  printf '%s\n' READY > "$STATE_FILE"
fi

CURRENT_STATE=""
if [[ -f "$STATE_FILE" ]]; then
  CURRENT_STATE="$(cat "$STATE_FILE")"
fi

case "$CURRENT_STATE" in
  AI_VERIFIED|HUMAN_ACCEPTED)
    echo "ERROR: Task $TASK_ID is already complete: $CURRENT_STATE"
    exit 10
    ;;
  RUNNING)
    echo "ERROR: Task $TASK_ID is actively running."
    echo "Human intervention required."
    exit 11
    ;;
esac

# Atomic lock prevents two OpenCode processes from working on the same task.
if ! mkdir "$LOCK_DIR" 2>/dev/null; then
  echo "ERROR: Active lock already exists for $TASK_ID."
  exit 12
fi

cleanup() {
  rm -rf "$LOCK_DIR"
}
trap cleanup EXIT

printf '%s\n' "$$" > "$LOCK_DIR/pid"
date -Is > "$LOCK_DIR/started_at"

./automation/task_state.sh "$TASK_ID" RUNNING

echo "========================================"
echo "COUPLE OS TASK RUNNER"
echo "========================================"
echo "Task: $TASK_ID"
echo "Git commit: DENIED"
echo "Git push: DENIED"
echo "Deployment: DENIED"
echo "PID: $$"
echo

echo "=== OPENCODE IMPLEMENTATION ==="

if ! opencode run \
  --dir "$ROOT" \
  --agent build \
  --auto \
  "Read and implement the task in $TASK.

Before changing anything:
1. Read AGENTS.md.
2. Read the relevant product, architecture, design, engineering, and roadmap documentation.
3. Read the active task completely.
4. Inspect the existing implementation and tests.
5. Inspect previously accepted functionality relevant to this task.

This task EXTENDS the currently accepted application.
Do not rebuild the application from zero.
Preserve previously accepted functionality unless this task explicitly changes it.

Implement ONLY this task.

Do not commit.
Do not push.
Do not deploy.
Do not modify product requirements.
Do not delete product documentation.
Do not implement future tasks.
Do not silently change architecture.

When implementation is complete, stop."
then
  echo "OpenCode reported an implementation failure."
  ./automation/task_state.sh "$TASK_ID" VERIFICATION_FAILED
  exit 20
fi

echo
echo "=== VERIFICATION ==="

if ! ./automation/verify.sh; then
  echo
  echo "TASK VERIFICATION FAILED"
  ./automation/task_state.sh "$TASK_ID" VERIFICATION_FAILED
  exit 20
fi

echo
echo "=== CHECKPOINT ==="

if ! ./automation/checkpoint.sh "$TASK_ID"; then
  echo "ERROR: Checkpoint creation failed."
  ./automation/task_state.sh "$TASK_ID" VERIFICATION_FAILED
  exit 21
fi

./automation/task_state.sh "$TASK_ID" AI_VERIFIED

echo
echo "========================================"
echo "TASK AI VERIFIED"
echo "========================================"
echo "Task: $TASK_ID"
echo "Human acceptance is still required."
echo

exit 0

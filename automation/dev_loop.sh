#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

START_TASK="${1:?Usage: dev_loop.sh tasks/COUPLE-XXX.md [max_tasks]}"
MAX_TASKS="${2:-1}"

if [[ ! -f "$START_TASK" ]]; then
  echo "ERROR: Task not found: $START_TASK"
  exit 2
fi

echo "========================================"
echo "COUPLE OS DEVELOPMENT LOOP"
echo "========================================"
echo "Starting task: $START_TASK"
echo "Maximum tasks: $MAX_TASKS"
echo "Dependency chain: EXPLICIT"
echo "Git commit: DENIED"
echo "Git push: DENIED"
echo "Deployment: DENIED"
echo

CURRENT="$START_TASK"
COMPLETED=0

while (( COMPLETED < MAX_TASKS )); do

  echo "========================================"
  echo "TASK $((COMPLETED + 1))/$MAX_TASKS"
  echo "========================================"
  echo "Current: $CURRENT"
  echo

  if ./automation/task_runner.sh "$CURRENT"; then

    COMPLETED=$((COMPLETED + 1))

    echo
    echo "TASK AI VERIFIED: $CURRENT"
    echo "Human acceptance is still required."
    echo

  else

    echo
    echo "TASK VERIFICATION FAILED: $CURRENT"
    echo "Attempting controlled bugfix..."
    echo

    if ./automation/bugfix_runner.sh "$CURRENT"; then

      COMPLETED=$((COMPLETED + 1))

      echo
      echo "TASK AI VERIFIED AFTER BUGFIX: $CURRENT"
      echo "Human acceptance is still required."
      echo

    else

      echo
      echo "========================================"
      echo "DEVELOPMENT STOPPED"
      echo "========================================"
      echo "Failed task: $CURRENT"
      echo "Reason: verification still failing."
      exit 20
    fi
  fi

  if (( COMPLETED >= MAX_TASKS )); then
    break
  fi

  TASK_ID="$(basename "$CURRENT" .md)"

  NEXT="$(./automation/task_chain.sh "$TASK_ID")"

  if [[ -z "$NEXT" ]]; then
    echo "No next task."
    break
  fi

  CURRENT="$NEXT"

  echo "NEXT APPROVED TASK: $CURRENT"
  echo
done

echo
echo "========================================"
echo "DEVELOPMENT LOOP FINISHED"
echo "========================================"
echo "Tasks completed this run: $COMPLETED/$MAX_TASKS"
echo "Human acceptance remains required."

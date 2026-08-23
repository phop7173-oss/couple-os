#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

TASKS=(
  COUPLE-014
  COUPLE-015
  COUPLE-016
  COUPLE-017
)

echo "========================================"
echo "COUPLE OS NIGHT DEVELOPMENT CHAIN"
echo "========================================"
echo

# Hard gate: COUPLE-013 must be human accepted.
if [[ ! -f .local/task-state/COUPLE-013.state ]]; then
  echo "STOP: COUPLE-013 has no state."
  exit 30
fi

STATE_013="$(cat .local/task-state/COUPLE-013.state)"

if [[ "$STATE_013" != "HUMAN_ACCEPTED" ]]; then
  echo "STOP: COUPLE-013 is not HUMAN_ACCEPTED."
  echo "Current state: $STATE_013"
  echo "Night chain will not start."
  exit 31
fi

echo "COUPLE-013: HUMAN_ACCEPTED"
echo

for TASK_ID in "${TASKS[@]}"; do
  TASK_FILE="tasks/$TASK_ID.md"

  echo "========================================"
  echo "NEXT TASK: $TASK_ID"
  echo "========================================"

  if [[ ! -f "$TASK_FILE" ]]; then
    echo "STOP: Missing task file: $TASK_FILE"
    exit 32
  fi

  # Every task starts only from READY.
  STATE_FILE=".local/task-state/$TASK_ID.state"

  if [[ ! -f "$STATE_FILE" ]]; then
    ./automation/task_state.sh "$TASK_ID" READY
  fi

  STATE="$(cat "$STATE_FILE")"

  case "$STATE" in
    READY)
      ;;
    AI_VERIFIED|HUMAN_ACCEPTED)
      echo "$TASK_ID already has state: $STATE"
      echo "STOPPING rather than skipping automatically."
      exit 33
      ;;
    *)
      echo "STOP: $TASK_ID has unsafe state: $STATE"
      exit 34
      ;;
  esac

  echo
  echo "Starting $TASK_ID..."
  echo

  if ./automation/task_runner.sh "$TASK_FILE"; then
    echo
    echo "$TASK_ID AI_VERIFIED"
    echo
  else
    echo
    echo "=== CONTROLLED BUGFIX ==="
    echo "Task: $TASK_ID"
    echo

    if ./automation/bugfix_runner.sh "$TASK_FILE"; then
      echo
      echo "$TASK_ID AI_VERIFIED AFTER BUGFIX"
      echo
    else
      echo
      echo "========================================"
      echo "NIGHT CHAIN STOPPED"
      echo "========================================"
      echo "Failed task: $TASK_ID"
      echo "No later task will start."
      exit 40
    fi
  fi

  # Require a checkpoint before continuing.
  if [[ ! -d ".checkpoints/$TASK_ID" ]]; then
    echo "STOP: No checkpoint for $TASK_ID."
    exit 41
  fi

  if [[ "$(cat "$STATE_FILE")" != "AI_VERIFIED" ]]; then
    echo "STOP: $TASK_ID did not reach AI_VERIFIED."
    exit 42
  fi

  echo "Checkpoint confirmed: $TASK_ID"
  echo "Proceeding to next task."
  echo
done

echo "========================================"
echo "NIGHT CHAIN COMPLETE"
echo "========================================"
echo "Completed:"
printf '  %s\n' "${TASKS[@]}"
echo
echo "Human acceptance is still required."
echo "No commit was created."
echo "No push was performed."
echo "No deployment was performed."

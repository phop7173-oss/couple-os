#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

TASK="${1:?Usage: task_state.sh COUPLE-XXX STATE}"
STATE="${2:?Usage: task_state.sh COUPLE-XXX STATE}"

mkdir -p "$ROOT/.local/task-state"

case "$STATE" in
  READY|RUNNING|VERIFICATION_FAILED|BUGFIX_RUNNING|BUGFIX_FAILED|AI_VERIFIED|HUMAN_ACCEPTED)
    ;;
  *)
    echo "ERROR: Invalid task state: $STATE"
    exit 2
    ;;
esac

printf '%s\n' "$STATE" > "$ROOT/.local/task-state/$TASK.state"
echo "$TASK -> $STATE"

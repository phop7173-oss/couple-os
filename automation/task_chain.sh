#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

declare -A NEXT_TASK=(
  [COUPLE-012]=COUPLE-013
  [COUPLE-013]=COUPLE-014
  [COUPLE-014]=COUPLE-015
  [COUPLE-015]=COUPLE-016
  [COUPLE-016]=COUPLE-017
)

TASK="${1:?Usage: task_chain.sh COUPLE-XXX}"

if [[ -z "${NEXT_TASK[$TASK]:-}" ]]; then
  echo "NO NEXT TASK DEFINED: $TASK"
  exit 1
fi

NEXT="${NEXT_TASK[$TASK]}"
FILE="tasks/${NEXT}.md"

if [[ ! -f "$FILE" ]]; then
  echo "ERROR: Next task file does not exist: $FILE"
  exit 2
fi

echo "$FILE"

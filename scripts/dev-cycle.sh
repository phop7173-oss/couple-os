#!/usr/bin/env bash
set -e

cd "$(dirname "$0")/.."

TASK_ID="${1:-}"

if [[ -z "$TASK_ID" ]]; then
  echo "Usage: ./scripts/dev-cycle.sh COUPLE-XXX"
  exit 1
fi

echo "=================================================="
echo " COUPLE OS — DEVELOPMENT CYCLE: $TASK_ID"
echo "=================================================="

echo
echo "[1] STATUS"
./scripts/status.sh

echo
echo "[2] CONTINUE"
./scripts/continue-task.sh "$TASK_ID"

echo
echo "[3] STATUS AFTER AI SESSION"
./scripts/status.sh

echo
echo "=================================================="
echo " AI SESSION COMPLETE"
echo "=================================================="
echo
echo "Next:"
echo "  Inspect result."
echo "  Run ./scripts/verify-task.sh if implementation changed."
echo "  Fix/re-run the same task if necessary."
echo "  Commit only after acceptance of the engineering state."

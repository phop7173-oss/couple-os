#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

TASK_ID="${1:-}"

if [[ -z "$TASK_ID" ]]; then
  echo "Usage: ./scripts/continue-task.sh COUPLE-XXX"
  exit 1
fi

echo "========================================"
echo " COUPLE OS — CONTINUE $TASK_ID"
echo "========================================"

echo
echo "[1/5] Repository state"
git status -sb

echo
echo "[2/5] Reconstructing state"
python3 orchestrator/reconstruct_state.py

echo
echo "[3/5] Validating lifecycle"
python3 orchestrator/validate_lifecycle.py

echo
echo "[4/5] Starting continuation"
python3 orchestrator/continue.py "$TASK_ID"

echo
echo "[5/5] State after session"
python3 orchestrator/reconstruct_state.py

echo
echo "========================================"
echo " CONTINUATION FINISHED: $TASK_ID"
echo "========================================"
git status -sb

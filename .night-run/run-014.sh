#!/usr/bin/env bash
set -u

cd "$(dirname "$0")/.."

TASK="COUPLE-014"
LOG="$PWD/.night-run/logs/${TASK}-run.log"

exec > >(tee -a "$LOG") 2>&1

echo "========================================"
echo " COUPLE OS — ${TASK}"
echo "========================================"
date

echo
echo "===== CONTEXT ====="
python3 orchestrator/runner.py "tasks/${TASK}.md" || exit $?

echo
echo "===== PLAN ====="
test -f "reports/${TASK}-opencode-plan.md" || {
    echo "ERROR: approved plan missing"
    exit 20
}

echo "Approved plan found."

echo
echo "===== STATE ====="
python3 orchestrator/reconstruct_state.py || true

echo
echo "===== LIFECYCLE ====="
python3 orchestrator/validate_lifecycle.py || true

echo
echo "===== IMPLEMENTATION ====="
python3 orchestrator/implementation_bridge.py "tasks/${TASK}.md"
EXIT_CODE=$?

echo
echo "===== FINAL STATE ====="
python3 orchestrator/reconstruct_state.py || true

echo
echo "===== GIT STATUS ====="
git status --short

echo
echo "========================================"
echo " ${TASK} FINISHED — EXIT ${EXIT_CODE}"
echo "========================================"
date

exit "$EXIT_CODE"

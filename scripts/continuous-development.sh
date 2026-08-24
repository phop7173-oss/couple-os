#!/usr/bin/env bash
set -u

cd "$(dirname "$0")/.."

if [[ $# -lt 1 ]]; then
    echo "Usage:"
    echo "  ./scripts/continuous-development.sh COUPLE-019 COUPLE-023"
    exit 1
fi

START_TASK="$1"
END_TASK="${2:-$1}"

echo "=================================================="
echo " COUPLE OS — CONTINUOUS DEVELOPMENT"
echo " $START_TASK → $END_TASK"
echo "=================================================="

echo
echo "===== BASELINE ====="
git status -sb
git log -1 --oneline

echo
echo "Safety rule:"
echo "The pipeline stops immediately on lifecycle or verification failure."
echo "No failed task is automatically committed."

for task in "$@"; do
    echo
    echo "=================================================="
    echo " STARTING $task"
    echo "=================================================="

    echo
    echo "===== BEFORE ====="
    git status -sb

    echo
    echo "===== ENGINEERING ====="
    if ! ./scripts/dev-cycle.sh "$task"; then
        echo
        echo "STOP: $task engineering session failed."
        exit 1
    fi

    echo
    echo "===== VERIFICATION ====="
    if ! ./scripts/verify-task.sh; then
        echo
        echo "STOP: $task verification failed."
        echo "Fix/re-run this task before continuing."
        exit 1
    fi

    echo
    echo "===== SAVE STATE ====="
    git status -sb

    git add -A

    if git diff --cached --quiet; then
        echo "No changes to commit for $task."
    else
        git commit -m "feat: complete $task"
    fi

    echo
    echo "===== AFTER $task ====="
    git status -sb
    git log -1 --oneline

    echo
    echo "===== $task COMPLETE ====="
done

echo
echo "=================================================="
echo " CONTINUOUS DEVELOPMENT COMPLETE"
echo "=================================================="

git status -sb
git log -5 --oneline

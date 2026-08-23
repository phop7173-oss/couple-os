#!/usr/bin/env bash
set -e

cd "$(git rev-parse --show-toplevel)"

if [ -z "${1:-}" ]; then
    echo "Usage: ./scripts/continue-task.sh COUPLE-XXX"
    exit 1
fi

python3 orchestrator/continue.py "$1"

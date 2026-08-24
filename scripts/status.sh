#!/usr/bin/env bash
set -e

cd "$(dirname "$0")/.."

echo "=================================================="
echo " COUPLE OS — DEVELOPMENT STATUS"
echo "=================================================="

echo
echo "===== BRANCH ====="
git status -sb

echo
echo "===== CURRENT COMMIT ====="
git log -1 --oneline

echo
echo "===== RECENT COMMITS ====="
git log -5 --oneline

echo
echo "===== PROJECT STATE ====="
if [[ -f .project-state/CURRENT.md ]]; then
  sed -n '1,220p' .project-state/CURRENT.md
else
  echo "CURRENT.md missing"
fi

echo
echo "===== ACTIVE TASK FILES ====="
find tasks -maxdepth 1 -type f -name 'COUPLE-*.md' | sort | tail -15

echo
echo "===== UNCOMMITTED FILES ====="
git status --short

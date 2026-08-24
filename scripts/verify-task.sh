#!/usr/bin/env bash
set -u

cd "$(dirname "$0")/.."

echo "=================================================="
echo " COUPLE OS — VERIFICATION"
echo "=================================================="

FAILED=0

run_check() {
  local name="$1"
  shift

  echo
  echo "===== $name ====="
  echo "+ $*"

  if "$@"; then
    echo "PASS: $name"
  else
    echo "FAIL: $name"
    FAILED=1
  fi
}

run_check "TYPECHECK" pnpm typecheck
run_check "LINT" pnpm lint
run_check "TESTS" pnpm test
run_check "BUILD" pnpm build

echo
echo "=================================================="

if [[ "$FAILED" -eq 0 ]]; then
  echo "ALL VERIFICATION GATES PASSED"
  exit 0
else
  echo "VERIFICATION FAILED"
  exit 1
fi

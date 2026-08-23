#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

echo "========================================"
echo "COUPLE OS VERIFICATION"
echo "========================================"

echo
echo "=== TYPECHECK ==="
pnpm -r --parallel typecheck

echo
echo "=== LINT ==="
pnpm lint

echo
echo "=== TEST ==="
pnpm test

echo
echo "=== BUILD ==="
pnpm -r --parallel \
  --filter './packages/*' \
  --filter './apps/server' \
  build

echo
echo "=== VERIFICATION PASSED ==="

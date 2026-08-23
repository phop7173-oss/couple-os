#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

# AI model is configuration, not application code.
# Override with:
#   COUPLE_OS_OPENCODE_MODEL=provider/model
MODEL="${COUPLE_OS_OPENCODE_MODEL:-opencode/big-pickle}"

echo "=== OPENCODE MODEL PREFLIGHT ==="
echo "OpenCode: $(opencode --version)"
echo "Requested model: $MODEL"

MODELS_OUTPUT="$(opencode models --refresh 2>&1)" || {
  echo
  echo "ERROR: Could not refresh OpenCode model catalog."
  echo "$MODELS_OUTPUT"
  exit 30
}

if ! printf '%s\n' "$MODELS_OUTPUT" | grep -Fxq "$MODEL"; then
  echo
  echo "ERROR: Requested OpenCode model is unavailable:"
  echo "  $MODEL"
  echo
  echo "Available models:"
  printf '%s\n' "$MODELS_OUTPUT" | grep '^opencode/' || true
  echo
  echo "Set COUPLE_OS_OPENCODE_MODEL to an available provider/model."
  exit 31
fi

echo "Model available: YES"
echo

exec opencode run --model "$MODEL" "$@"

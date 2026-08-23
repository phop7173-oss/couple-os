#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

# Human/operator preference.
# Example:
#   export COUPLE_OS_OPENCODE_MODEL="opencode/big-pickle"
#
# The model is NEVER trusted blindly. It is checked against the
# currently available OpenCode model list.
REQUESTED_MODEL="${COUPLE_OS_OPENCODE_MODEL:-}"

# Refresh the model registry.
MODELS="$(opencode models --refresh 2>/dev/null || true)"

if [[ -z "$MODELS" ]]; then
  echo "ERROR: OpenCode model registry could not be refreshed." >&2
  echo "AI execution must stop rather than assuming a model is available." >&2
  exit 30
fi

# Extract model IDs from the normal OpenCode output.
AVAILABLE_MODELS="$(
  printf '%s\n' "$MODELS" |
    sed -n 's/^[[:space:]]*\(opencode\/[^[:space:]]*\)[[:space:]]*$/\1/p'
)"

if [[ -z "$AVAILABLE_MODELS" ]]; then
  echo "ERROR: No OpenCode models are currently available." >&2
  echo >&2
  printf '%s\n' "$MODELS" >&2
  exit 31
fi

# If the operator explicitly selected a model, require it to exist.
if [[ -n "$REQUESTED_MODEL" ]]; then
  if printf '%s\n' "$AVAILABLE_MODELS" | grep -Fxq "$REQUESTED_MODEL"; then
    printf '%s\n' "$REQUESTED_MODEL"
    exit 0
  fi

  echo "ERROR: Requested Couple OS model is unavailable:" >&2
  echo "  $REQUESTED_MODEL" >&2
  echo >&2
  echo "Currently available models:" >&2
  printf '%s\n' "$AVAILABLE_MODELS" >&2
  echo >&2
  echo "Set COUPLE_OS_OPENCODE_MODEL to an available model." >&2
  exit 32
fi

# No explicit model was selected.
#
# Choose the first currently available OpenCode model instead of
# assuming that a historical model name still exists.
SELECTED_MODEL="$(printf '%s\n' "$AVAILABLE_MODELS" | head -n 1)"

if [[ -z "$SELECTED_MODEL" ]]; then
  echo "ERROR: Could not select an available OpenCode model." >&2
  exit 33
fi

echo "No COUPLE_OS_OPENCODE_MODEL configured." >&2
echo "Using currently available model: $SELECTED_MODEL" >&2

printf '%s\n' "$SELECTED_MODEL"

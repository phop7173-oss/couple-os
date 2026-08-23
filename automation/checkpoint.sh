#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

TASK="${1:?Usage: checkpoint.sh COUPLE-XXX}"

SAFE_TASK="$(printf '%s' "$TASK" | tr '/ ' '__')"
CHECKPOINT_DIR="$ROOT/.checkpoints/$SAFE_TASK"

rm -rf "$CHECKPOINT_DIR"
mkdir -p "$CHECKPOINT_DIR"

# Capture tracked modifications.
git diff --binary HEAD > "$CHECKPOINT_DIR/working-tree.patch"

# Capture untracked files separately so new files are not lost.
git status --short > "$CHECKPOINT_DIR/status.txt"

{
  echo "TASK=$TASK"
  echo "TIMESTAMP=$(date -Is)"
  echo
  echo "=== STATUS ==="
  cat "$CHECKPOINT_DIR/status.txt"
  echo
  echo "=== HEAD ==="
  git rev-parse HEAD
} > "$CHECKPOINT_DIR/metadata.txt"

# Record untracked files and their contents.
mkdir -p "$CHECKPOINT_DIR/untracked"

git ls-files --others --exclude-standard -z |
while IFS= read -r -d '' file; do
  cp --parents "$file" "$CHECKPOINT_DIR/untracked"
done

echo "CHECKPOINT SAVED: $CHECKPOINT_DIR"

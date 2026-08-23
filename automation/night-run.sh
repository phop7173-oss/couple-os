#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

LOG_DIR="$ROOT/.night-run"
mkdir -p "$LOG_DIR"

echo "========================================"
echo "COUPLE OS OVERNIGHT AI RUN"
echo "========================================"
echo

echo "Repository:"
git status --short

echo
echo "Current commit:"
git rev-parse --short HEAD

echo
echo "Checking baseline..."
./automation/verify.sh

run_task() {
  local task="$1"
  local log="$LOG_DIR/${task}.log"

  echo
  echo "========================================"
  echo "STARTING $task"
  echo "========================================"

  if [ ! -f "tasks/${task}.md" ]; then
    echo "ERROR: tasks/${task}.md does not exist."
    echo "STOPPING. The agent must never invent a missing task."
    exit 1
  fi

  echo "Task definition:"
  sed -n '1,260p' "tasks/${task}.md"

  echo
  echo "Resolving currently available OpenCode model..."

  MODEL="$(./automation/opencode_model.sh)"

  echo "Selected OpenCode model: $MODEL"

  echo "Running OpenCode for $task..."

  opencode run     --model "$MODEL" \
    "You are working on Couple OS.

Read and obey:
- docs/ENGINEERING.md
- docs/DEPENDENCIES.md
- docs/TESTING.md
- docs/DEVELOPMENT-RULES.md
- docs/NEXT-TASK.md
- tasks/${task}.md

Execute ONLY ${task}.

Before coding:
1. inspect the existing implementation;
2. inspect relevant tests;
3. inspect package versions before changing dependencies;
4. understand the existing architecture.

During implementation:
- do not invent requirements;
- do not change unrelated features;
- do not upgrade dependencies unnecessarily;
- add or update appropriate tests;
- add regression coverage when appropriate.

After implementation:
1. run the relevant focused tests;
2. run ./automation/verify.sh;
3. inspect git diff;
4. ensure only task-related changes remain.

If a required task definition or requirement is missing, STOP and report it.
Do not guess.

Do not declare the task complete unless verification passes." \
    2>&1 | tee "$log"

  echo
  echo "Verification gate after $task..."
  ./automation/verify.sh

  echo
  echo "$task PASSED."
}

run_task "COUPLE-015"
run_task "COUPLE-016"
run_task "COUPLE-017"
run_task "COUPLE-018"

echo
echo "========================================"
echo "OVERNIGHT RUN COMPLETE"
echo "========================================"

git status --short
git log -5 --oneline

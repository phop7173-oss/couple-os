#!/usr/bin/env python3

from pathlib import Path
from datetime import datetime
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent
REPORTS = ROOT / "reports"
STATE = ROOT / ".project-state"

def run(cmd):
    r = subprocess.run(cmd, cwd=ROOT, text=True, capture_output=True)
    return r.returncode, (r.stdout + "\n" + r.stderr).strip()

def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text.strip() + "\n", encoding="utf-8")

def main():
    if len(sys.argv) != 2:
        print("Usage: python3 orchestrator/enforce_lifecycle.py COUPLE-XXX")
        return 1

    task_id = sys.argv[1]
    task = ROOT / "tasks" / f"{task_id}.md"

    if not task.exists():
        print(f"TASK NOT FOUND: {task}")
        return 1

    timestamp = datetime.now().isoformat(timespec="seconds")
    status_code, status = run(["git", "status", "--short"])
    _, diff = run(["git", "diff", "--stat"])

    save = REPORTS / f"{task_id}-save-point.md"
    completion = REPORTS / f"{task_id}-COMPLETION.md"

    write(save, f"""
# {task_id} — Save Point

Generated: {timestamp}

## Task
{task_id}

## Repository Status
{status or "(clean)"}

## Diff Summary
{diff or "(no unstaged diff)"}

## Lifecycle State
IMPLEMENTATION_IN_PROGRESS

## Truth Rule
Actual source code, tests, verification results, and Git state are authoritative.

## Next Action
Continue implementation and verification of {task_id}.

## Handoff
Another AI must reconstruct repository state before continuing.
""")

    write(completion, f"""
# {task_id} — Completion Record

Generated: {timestamp}

## Task
{task_id}

## Status
NOT VERIFIED COMPLETE

## Verification
No completion claim is permitted until actual verification evidence exists.

## Required Before Completion
- typecheck
- lint
- tests
- build
- task-specific verification
- security review
- scope review
- git diff review

## Human Acceptance
PENDING
""")

    print(f"LIFECYCLE EVIDENCE CREATED: {task_id}")
    print(f"Save point: {save.relative_to(ROOT)}")
    print(f"Completion record: {completion.relative_to(ROOT)}")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())

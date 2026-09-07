#!/usr/bin/env python3

from pathlib import Path
from datetime import datetime
import re
import subprocess

ROOT = Path(__file__).resolve().parent.parent
TASKS = ROOT / "tasks"
REPORTS = ROOT / "reports"
STATE = ROOT / ".project-state"

TASK_RE = re.compile(r"^(COUPLE-\d+[A-Z]*)\.md$")


def task_order(task_id):
    """Sort key honoring letter-suffixed task ids (e.g. COUPLE-023B)."""
    match = re.search(r"COUPLE-(\d+)([A-Z]*)$", task_id)
    if not match:
        return (-1, "")
    return (int(match.group(1)), match.group(2))


def run(cmd):
    result = subprocess.run(
        cmd,
        cwd=ROOT,
        text=True,
        capture_output=True,
    )
    return result.returncode, result.stdout.strip()


def task_files():
    found = []

    for path in TASKS.glob("COUPLE-*.md"):
        match = TASK_RE.match(path.name)
        if match:
            found.append((match.group(1), path))

    return sorted(found, key=lambda item: task_order(item[0]))


def read(path):
    return path.read_text(encoding="utf-8")


def extract(task_text, field):
    match = re.search(
        rf"^\s*{re.escape(field)}:\s*(.+)$",
        task_text,
        re.MULTILINE,
    )
    return match.group(1).strip() if match else ""


def dependency(task_text):
    value = extract(task_text, "Dependency")
    if not value:
        value = extract(task_text, "Dependencies")
    return value or "-"


def has_completion_report(task_id):
    return any(
        REPORTS.glob(f"{task_id}-COMPLETION.md")
    )


def has_save_point(task_id):
    return any(
        REPORTS.glob(f"{task_id}-save-point.md")
    )


def has_plan(task_id):
    names = [
        f"{task_id}-opencode-plan.md",
        f"{task_id}-plan.md",
        f"{task_id}-planning.md",
    ]

    return any((REPORTS / name).exists() for name in names)


def source_evidence(task_id):
    code, output = run(
        [
            "rg",
            "-n",
            task_id,
            "apps",
            "packages",
            "--glob",
            "!node_modules/**",
        ]
    )

    return code == 0 and bool(output.strip())


def test_evidence(task_id):
    # Only search directories that exist. Passing a missing path makes rg
    # exit non-zero even when the existing paths have matches, which used to
    # force tests evidence to N for every task.
    dirs = [
        name
        for name in ("apps", "packages", "tests", "test")
        if (ROOT / name).is_dir()
    ]

    if not dirs:
        return False

    code, output = run(
        [
            "rg",
            "-n",
            task_id,
            *dirs,
            "--glob",
            "!node_modules/**",
        ]
    )

    return code == 0 and bool(output.strip())


def git_evidence(task_id):
    code, output = run(
        [
            "git",
            "log",
            "--all",
            "--oneline",
            "--grep",
            task_id,
        ]
    )

    return code == 0 and bool(output.strip())


def derive_state(task_id, task_text, known):
    explicit = extract(task_text, "Status")

    completion = has_completion_report(task_id)
    save_point = has_save_point(task_id)
    plan = has_plan(task_id)
    source = source_evidence(task_id)
    tests = test_evidence(task_id)
    git = git_evidence(task_id)

    # Completion requires evidence outside the task file itself.
    if completion and source and tests:
        return "COMPLETED"

    # Implementation evidence exists, but completion evidence is incomplete.
    if source and tests:
        return "IMPLEMENTED_NEEDS_VERIFICATION"

    if plan:
        return "PLANNED"

    if explicit in {
        "APPROVED_FOR_IMPLEMENTATION",
        "READY_FOR_IMPLEMENTATION",
    }:
        return "READY_FOR_IMPLEMENTATION"

    if explicit in {
        "IN_PROGRESS",
        "IMPLEMENTING",
        "IMPLEMENTATION",
    }:
        return "IN_PROGRESS"

    if git and not source:
        return "GIT_EVIDENCE_ONLY"

    return known or "NOT_STARTED"


def build_matrix():
    previous = {}

    current_file = STATE / "CURRENT.md"

    if current_file.exists():
        text = read(current_file)

        for match in re.finditer(
            r"\|\s*(COUPLE-\d+[A-Z]*)\s*\|\s*([A-Z_]+)",
            text,
        ):
            previous[match.group(1)] = match.group(2)

    matrix = []

    for task_id, path in task_files():
        text = read(path)

        state = derive_state(
            task_id,
            text,
            previous.get(task_id, "NOT_STARTED"),
        )

        matrix.append(
            {
                "id": task_id,
                "state": state,
                "dependency": dependency(text),
                "plan": has_plan(task_id),
                "save_point": has_save_point(task_id),
                "completion": has_completion_report(task_id),
                "source": source_evidence(task_id),
                "tests": test_evidence(task_id),
                "git": git_evidence(task_id),
            }
        )

    return matrix


def choose_current(matrix):
    """
    Reconstruct the active task from the dependency chain.

    Do not select the first IMPLEMENTED_NEEDS_VERIFICATION task globally.
    Older unfinished tasks may exist outside the current production chain.

    Selection rule:
    1. Find the highest-numbered COMPLETED task.
    2. Select the lowest-numbered task after it whose dependencies are all
       COMPLETED.
    3. If no such task exists, fall back to the lowest-numbered non-completed
       task whose dependencies are satisfied.
    """

    def task_number(task):
        match = re.search(r"COUPLE-(\d+)", task["id"])
        return int(match.group(1)) if match else -1

    completed = {
        item["id"]
        for item in matrix
        if item["state"] == "COMPLETED"
    }

    ordered = sorted(matrix, key=task_number)

    completed_numbers = [
        task_number(item)
        for item in ordered
        if item["state"] == "COMPLETED"
    ]

    latest_completed = max(completed_numbers) if completed_numbers else -1

    def dependencies_satisfied(item):
        dependencies = item.get("dependencies", [])
        return all(dep in completed for dep in dependencies)

    # Primary rule: continue the main numbered production chain.
    candidates = [
        item
        for item in ordered
        if task_number(item) > latest_completed
        and item["state"] != "COMPLETED"
        and dependencies_satisfied(item)
    ]

    if candidates:
        return candidates[0]["id"]

    # Fallback: any dependency-satisfied unfinished task.
    candidates = [
        item
        for item in ordered
        if item["state"] != "COMPLETED"
        and dependencies_satisfied(item)
    ]

    if candidates:
        return candidates[0]["id"]

    return "UNKNOWN"


def write_state(matrix):
    branch_code, branch = run(
        ["git", "branch", "--show-current"]
    )

    head_code, head = run(
        ["git", "rev-parse", "--short", "HEAD"]
    )

    status_code, status = run(
        ["git", "status", "--short"]
    )

    current = choose_current(matrix)

    rows = []

    for item in matrix:
        rows.append(
            "| {id} | {state} | {dependency} | {evidence} |".format(
                id=item["id"],
                state=item["state"],
                dependency=item["dependency"],
                evidence=(
                    f"plan={'Y' if item['plan'] else 'N'}, "
                    f"source={'Y' if item['source'] else 'N'}, "
                    f"tests={'Y' if item['tests'] else 'N'}, "
                    f"save={'Y' if item['save_point'] else 'N'}, "
                    f"completion={'Y' if item['completion'] else 'N'}, "
                    f"git={'Y' if item['git'] else 'N'}"
                ),
            )
        )

    content = f"""# Couple OS — Current State

Generated: {datetime.now().isoformat(timespec="seconds")}

## Repository

Branch: {branch or "UNKNOWN"}
HEAD: {head or "UNKNOWN"}

## Current Task

{current}

## Task Matrix

| Task | State | Dependencies | Evidence |
|---|---|---|---|
{chr(10).join(rows)}

## Truth Hierarchy

1. Actual source code
2. Tests
3. Verification results
4. Git history
5. Task metadata
6. Save points
7. Reports
8. Conversation

## State Rules

A task file cannot prove its own completion.

COMPLETED requires:

- implementation evidence
- test evidence
- completion report

IMPLEMENTED_NEEDS_VERIFICATION means implementation appears to exist but completion evidence is incomplete.

PLANNED means a valid plan exists but implementation evidence is not established.

READY_FOR_IMPLEMENTATION means the task is approved but implementation evidence is absent.

## Git Status

```text
{status or "(clean)"}
```
"""

    STATE.mkdir(parents=True, exist_ok=True)
    target_file = STATE / "CURRENT.md"
    target_file.write_text(content, encoding="utf-8")
    print(f"✅ State successfully written to {target_file}")


if __name__ == "__main__":
    write_state(build_matrix())

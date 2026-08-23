#!/usr/bin/env python3

from pathlib import Path
import re
import subprocess
import sys
from datetime import datetime

ROOT = Path(__file__).resolve().parent.parent
TASKS = ROOT / "tasks"
REPORTS = ROOT / "reports"
STATE = ROOT / ".project-state"


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8") if path.exists() else ""


def run(*cmd: str) -> str:
    try:
        result = subprocess.run(
            list(cmd),
            cwd=ROOT,
            text=True,
            capture_output=True,
        )
        return (result.stdout + "\n" + result.stderr).strip()
    except Exception as exc:
        return f"ERROR: {exc}"


def task_id_from(path: Path) -> str:
    return path.stem


def extract_state(task_id: str) -> str:
    completion = REPORTS / f"{task_id}-completion.md"
    save = REPORTS / f"{task_id}-save-point.md"
    verification = REPORTS / f"{task_id}-verification.md"
    plan = REPORTS / f"{task_id}-opencode-plan.md"

    if completion.exists():
        text = read(completion)

        if re.search(
            r"(FINAL STATE|STATE)\s*:?\s*COMPLETED|"
            r"^#\s*(COMPLETED|TASK COMPLETION)",
            text,
            re.I | re.M,
        ):
            return "COMPLETED"

    if verification.exists():
        text = read(verification)

        if re.search(r"\bBLOCKED\b", text, re.I):
            return "BLOCKED"

        if re.search(r"\bFAILED\b", text, re.I):
            return "FAILED"

        return "VERIFICATION"

    if save.exists():
        text = read(save)

        match = re.search(
            r"^##?\s*(?:State|Task State)\s*\n+\s*([A-Z_]+)",
            text,
            re.I | re.M,
        )

        if match:
            return match.group(1).upper()

        if re.search(r"\bBLOCKED\b", text, re.I):
            return "BLOCKED"

        return "PARTIAL"

    if plan.exists():
        return "READY_FOR_IMPLEMENTATION"

    context = REPORTS / f"{task_id}-execution-context.md"

    if context.exists():
        return "PLANNING"

    return "NOT_STARTED"


def extract_dependencies(text: str) -> list[str]:
    found = []

    patterns = [
        r"(?:depends on|dependency|dependencies)\s*:?\s*([^\n]+)",
        r"(?:requires)\s*:?\s*([^\n]+)",
    ]

    for pattern in patterns:
        for match in re.finditer(pattern, text, re.I):
            for task in re.findall(r"COUPLE-\d{3,}", match.group(1).upper()):
                if task not in found:
                    found.append(task)

    return found


def main() -> int:
    STATE.mkdir(exist_ok=True)

    tasks = sorted(
        TASKS.glob("COUPLE-*.md"),
        key=lambda p: p.name,
    )

    records = []

    for task in tasks:
        task_id = task_id_from(task)
        text = read(task)
        state = extract_state(task_id)
        dependencies = extract_dependencies(text)

        records.append(
            (task_id, state, dependencies)
        )

    current_task = None

    priority = {
        "IMPLEMENTING": 0,
        "VERIFICATION": 1,
        "PARTIAL": 2,
        "BLOCKED": 3,
        "FAILED": 4,
        "READY_FOR_IMPLEMENTATION": 5,
        "PLANNING": 6,
        "NOT_STARTED": 7,
        "COMPLETED": 99,
    }

    candidates = sorted(
        [r for r in records if r[1] != "COMPLETED"],
        key=lambda r: (priority.get(r[1], 50), r[0]),
    )

    if candidates:
        current_task = candidates[0][0]

    git_status = run("git", "status", "--short")
    branch = run("git", "branch", "--show-current")
    commit = run("git", "rev-parse", "--short", "HEAD")

    lines = [
        "# Couple OS — Current State",
        "",
        f"Generated: {datetime.now().isoformat(timespec='seconds')}",
        "",
        "## Repository",
        f"Branch: {branch}",
        f"HEAD: {commit}",
        "",
        "## Current Task",
        current_task or "ALL_DISCOVERED_TASKS_COMPLETED",
        "",
        "## Task Matrix",
        "",
        "| Task | State | Dependencies |",
        "|---|---|---|",
    ]

    for task_id, state, deps in records:
        lines.append(
            f"| {task_id} | {state} | "
            f"{', '.join(deps) if deps else '-'} |"
        )

    lines.extend([
        "",
        "## Git Status",
        "```text",
        git_status or "(clean)",
        "```",
        "",
        "## Truth Policy",
        "",
        "Actual source code > tests > verification > git history > "
        "task state > save points > reports > conversation.",
        "",
        "## Recovery Rule",
        "",
        "Never claim completion without implementation and verification evidence.",
        "",
    ])

    (STATE / "CURRENT.md").write_text(
        "\n".join(lines),
        encoding="utf-8",
    )

    task_graph = [
        "# Couple OS — Task Graph",
        "",
        "| Task | State | Dependencies |",
        "|---|---|---|",
    ]

    for task_id, state, deps in records:
        task_graph.append(
            f"| {task_id} | {state} | "
            f"{', '.join(deps) if deps else '-'} |"
        )

    (STATE / "TASK-GRAPH.md").write_text(
        "\n".join(task_graph) + "\n",
        encoding="utf-8",
    )

    print("STATE RECONSTRUCTED")
    print()
    print(f"Current task: {current_task or 'none'}")
    print(f"Tasks discovered: {len(records)}")
    print(f"State file: {STATE / 'CURRENT.md'}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())

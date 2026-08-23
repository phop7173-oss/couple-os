#!/usr/bin/env python3

from pathlib import Path
import subprocess
import sys
from datetime import datetime

ROOT = Path(__file__).resolve().parent.parent
TASKS = ROOT / "tasks"
REPORTS = ROOT / "reports"
STATE = ROOT / ".project-state"
PROMPTS = ROOT / ".project-state" / "continuation"


def run(command: list[str]) -> str:
    result = subprocess.run(
        command,
        cwd=ROOT,
        text=True,
        capture_output=True,
    )

    output = result.stdout.strip()

    if result.stderr.strip():
        output += "\n\n[stderr]\n" + result.stderr.strip()

    if result.returncode != 0:
        raise RuntimeError(
            f"Command failed: {' '.join(command)}\n{output}"
        )

    return output


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8") if path.exists() else ""


def main() -> int:
    if len(sys.argv) != 2:
        print(
            "Usage: python3 orchestrator/continue.py COUPLE-XXX"
        )
        return 1

    task_id = sys.argv[1].replace(".md", "")

    task = TASKS / f"{task_id}.md"

    if not task.exists():
        print(f"Task not found: {task}")
        return 1

    STATE.mkdir(exist_ok=True)
    PROMPTS.mkdir(exist_ok=True)

    print("========================================")
    print(f" COUPLE OS CONTINUATION: {task_id}")
    print("========================================")
    print()

    print("[1/7] Reconstructing repository state...")
    run(["python3", "orchestrator/reconstruct_state.py"])

    print("[2/7] Reading persistent project memory...")

    project = read(ROOT / "PROJECT.md")
    agents = read(ROOT / "AGENTS.md")
    product = read(ROOT / "docs/PRODUCT.md")
    team = read(ROOT / "docs/ai/TEAM.md")
    workflow = read(ROOT / "docs/ai/WORKFLOW.md")
    contract = read(ROOT / "docs/ai/TASK_CONTRACT.md")
    current = read(STATE / "CURRENT.md")
    graph = read(STATE / "TASK-GRAPH.md")
    architecture = read(STATE / "ARCHITECTURE.md")
    decisions = read(STATE / "DECISIONS.md")
    environment = read(STATE / "ENVIRONMENT.md")

    context = read(
        REPORTS / f"{task_id}-execution-context.md"
    )

    plan = read(
        REPORTS / f"{task_id}-opencode-plan.md"
    )

    save = read(
        REPORTS / f"{task_id}-save-point.md"
    )

    completion = read(
        REPORTS / f"{task_id}-COMPLETION.md"
    )

    print("[3/7] Checking task evidence...")

    prompt = PROMPTS / f"{task_id}.md"

    prompt.write_text(
        f"""# COUPLE OS — CONTINUATION SESSION

Generated:
{datetime.now().isoformat(timespec="seconds")}

You are joining an existing software project.

Do NOT rely on conversation history.

The repository is the persistent project memory.

---

# OPERATING RULE

Reconstruct reality from repository evidence before changing anything.

Truth hierarchy:

SOURCE CODE
>
TESTS
>
VERIFICATION
>
GIT HISTORY
>
CURRENT STATE
>
SAVE POINT
>
REPORTS
>
CONVERSATION

If evidence conflicts, investigate the higher-priority source.

Never fabricate completion.

Never assume a report means code was implemented.

Never silently change architecture.

Never expand task scope.

---

# PROJECT MEMORY

{project}

---

# ENGINEERING CONTRACT

{agents}

---

# PRODUCT

{product}

---

# TEAM

{team}

---

# WORKFLOW

{workflow}

---

# TASK CONTRACT

{contract}

---

# CURRENT PROJECT STATE

{current}

---

# TASK GRAPH

{graph}

---

# ARCHITECTURE MEMORY

{architecture}

---

# DECISION MEMORY

{decisions}

---

# ENVIRONMENT MEMORY

{environment}

---

# CURRENT TASK

{read(task)}

---

# EXISTING EXECUTION CONTEXT

{context}

---

# EXISTING APPROVED PLAN

{plan if plan else "NO APPROVED PLAN"}

---

# LATEST SAVE POINT

{save if save else "NO SAVE POINT"}

---

# EXISTING COMPLETION RECORD

{completion if completion else "NO COMPLETION RECORD"}

---

# REQUIRED CONTINUATION PROTOCOL

1. Inspect actual repository source.
2. Inspect tests.
3. Inspect git status and recent history.
4. Reconstruct the actual task state.
5. Verify dependencies.
6. Detect unfinished implementation.
7. Detect failed or stale claims.
8. If planning is required, create/update the approved planning report.
9. If implementation is required, implement only the task.
10. Run relevant verification.
11. Record failures honestly.
12. Create/update the task save point.
13. If genuinely complete, create the completion report.
14. Update .project-state/CURRENT.md.
15. Identify the exact next task/action.
16. Never commit or push unless explicitly instructed.

---

# SAVE-POINT REQUIREMENT

Before stopping, ALWAYS leave:

reports/{task_id}-save-point.md

The save point must contain:

- actual state
- implemented work
- unimplemented work
- files changed
- verification results
- failures
- blockers
- architecture decisions
- security review
- scope review
- exact next action
- recovery instructions

---

# COMPLETION REQUIREMENT

Only create:

reports/{task_id}-completion.md

when the task is actually complete.

Completion requires evidence.

Do not mark a blocked, partially implemented or unverified task completed.

---

# FINAL CONTINUATION REPORT

Return:

## State
## Evidence
## Implemented
## Remaining
## Verification
## Failures
## Environment Blockers
## Architecture Decisions
## Security Review
## Scope Review
## Save Point
## Next Exact Action
## AI VERIFIED
## HUMAN ACCEPTED
""",
        encoding="utf-8",
    )

    print("[4/7] Continuation prompt created:")
    print(f"        {prompt.relative_to(ROOT)}")

    print("[5/7] Validating lifecycle...")
    lifecycle = subprocess.run(
        ["python3", "orchestrator/validate_lifecycle.py"],
        cwd=ROOT,
        text=True,
    )

    if lifecycle.returncode != 0:
        print()
        print("Lifecycle evidence has issues.")
        print("OpenCode will repair evidence/state before proceeding.")
        print()

    print("[6/7] Starting engineering agent...")
    print()

    result = subprocess.run(
        [
            "opencode",
            "run",
            str(prompt),
            "--dir",
            str(ROOT),
        ],
        cwd=ROOT,
    )

    print()
    print("[7/7] Reconstructing state after agent session...")

    run(["python3", "orchestrator/reconstruct_state.py"])

    print()
    print("========================================")
    print(" CONTINUATION SESSION FINISHED")
    print("========================================")
    print()

    return result.returncode


if __name__ == "__main__":
    raise SystemExit(main())

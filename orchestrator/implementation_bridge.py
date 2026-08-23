#!/usr/bin/env python3

from pathlib import Path
import subprocess
import sys
from datetime import datetime


ROOT = Path(__file__).resolve().parent.parent
REPORTS = ROOT / "reports"


def read_file(path: Path) -> str:
    if not path.exists():
        raise FileNotFoundError(f"File not found: {path}")

    return path.read_text(encoding="utf-8")


def run_command(command: list[str]) -> tuple[int, str]:
    result = subprocess.run(
        command,
        cwd=ROOT,
        text=True,
        capture_output=True,
    )

    output = result.stdout.strip()

    if result.stderr.strip():
        output += "\n\n[stderr]\n" + result.stderr.strip()

    return result.returncode, output


def run_opencode(
    message: str,
    context_file: Path,
    plan_file: Path,
) -> tuple[int, str]:

    command = [
        "opencode",
        "run",
        message,
        "-f",
        str(context_file),
        "-f",
        str(plan_file),
        "--dir",
        str(ROOT),
        "--format",
        "default",
    ]

    return run_command(command)


def main() -> int:
    if len(sys.argv) != 2:
        print(
            "Usage: python3 "
            "orchestrator/implementation_bridge.py "
            "<task-file>"
        )
        return 1

    task_path = ROOT / sys.argv[1]

    if not task_path.exists():
        print(f"Task not found: {task_path}")
        return 1

    task_id = task_path.stem

    context_file = (
        REPORTS / f"{task_id}-execution-context.md"
    )

    plan_file = (
        REPORTS / f"{task_id}-opencode-plan.md"
    )

    if not context_file.exists():
        print(f"Missing execution context: {context_file}")
        return 1

    if not plan_file.exists():
        print(f"Missing approved planning report: {plan_file}")
        return 1

    try:
        task = read_file(task_path)
        plan = read_file(plan_file)

        prompt = f"""
You are the IMPLEMENTATION ENGINEER for Couple OS.

TASK:
{task}

APPROVED ARCHITECTURE PLAN:
{plan}

MODE:
IMPLEMENTATION

You have authority to modify application source code and create
required project files for this task.

You may:
- inspect the repository
- create application source files
- modify application source files
- create configuration required by the task
- install required dependencies
- create database foundation files required by the task
- run tests
- run linting
- run type checking
- run builds
- fix implementation failures
- update development documentation required by the task

You MUST NOT:
- modify product requirements
- change the approved architecture
- expand product scope
- implement out-of-scope product features
- commit to Git
- push to GitHub
- deploy
- perform destructive operations
- delete unrelated files
- weaken security controls
- create fake authentication
- create fake database success
- fabricate verification results

IMPORTANT:

COUPLE-010 is a FOUNDATION task.

The repository currently has no application source code.

Implement ONLY the approved application foundation.

Required foundation:

apps/mobile
apps/server

packages/shared
packages/contracts
packages/db

Approved technologies:

TypeScript
pnpm workspaces
Expo + React Native
Fastify
Socket.IO
PostgreSQL-compatible architecture
Drizzle ORM
Zod
Vitest

Do NOT implement:

Movie Date
movie playback
playback synchronization
movie upload
movie download
chat
reactions
character animations
date planner
relationship intelligence
shopping recommendations
advertisements
subscriptions
payments
social feed
AI relationship assistant

AUTHENTICATION:

Do not create custom authentication.

Create only the integration boundary for future managed authentication.

DATABASE:

Do not fabricate PostgreSQL connectivity.

If PostgreSQL is unavailable, report that honestly.

REALTIME:

Create only the Socket.IO foundation and typed event architecture.

Do not implement Movie Date synchronization.

QUALITY:

Use strict TypeScript.

Avoid unnecessary dependencies.

Avoid dead code.

Avoid speculative abstractions.

Follow existing repository conventions.

Before considering the task complete:

1. inspect the repository
2. implement the foundation
3. install dependencies
4. run type checking
5. run lint
6. run tests
7. run production build
8. start the backend
9. verify /health
10. start mobile if environment permits
11. inspect git diff
12. check for secrets
13. check for out-of-scope functionality

If an environment limitation prevents verification, explicitly report:

ENVIRONMENT BLOCKED

Do not claim the verification succeeded.

Do not commit or push.

After implementation, return a concise implementation report containing:

## Implemented

## Files Changed

## Verification

## Environment Blockers

## Architecture Deviations

## Known Limitations

## Next Recommended Task

## AI VERIFIED

## HUMAN ACCEPTED

HUMAN ACCEPTED must remain empty.

You MUST execute the implementation now.

Do not return a plan.
Do not merely inspect the repository.
Do not leave implementation todos unchecked.
Do not finish successfully while apps/mobile, apps/server,
packages/shared, packages/contracts, and packages/db are absent.

Your responsibility in this stage is to create the actual foundation.

If a tool permission or environment limitation prevents a required
operation, stop and report the exact blocker instead of returning
success.

Before your final response, verify that the implementation files
actually exist.

The repository itself is the implementation target.
Do the work rather than merely describing what should be done.
""".strip()

        prompt_file = (
            REPORTS /
            f"{task_id}-implementation-prompt.md"
        )

        prompt_file.write_text(
            prompt,
            encoding="utf-8",
        )

        print("OPENING OPENCODE IMPLEMENTATION STAGE...")
        print()
        print("Mode: IMPLEMENTATION")
        print(f"Task: {task_id}")
        print()
        print("Source write: ALLOWED")
        print("Dependency install: ALLOWED")
        print("Database migration: ALLOWED")
        print("Git commit: DENIED")
        print("Git push: DENIED")
        print("Deployment: DENIED")
        print("Destructive operations: DENIED")
        print()

        return_code, output = run_opencode(
            prompt,
            context_file,
            plan_file,
        )

        report_file = (
            REPORTS /
            f"{task_id}-implementation-report.md"
        )

        # Process exit code alone is NOT evidence of implementation.
        # Verify that the required application foundation actually exists.
        required_paths = [
            ROOT / "package.json",
            ROOT / "pnpm-workspace.yaml",
            ROOT / "apps" / "mobile",
            ROOT / "apps" / "server",
            ROOT / "packages" / "shared",
            ROOT / "packages" / "contracts",
            ROOT / "packages" / "db",
        ]

        missing_paths = [
            str(path.relative_to(ROOT))
            for path in required_paths
            if not path.exists()
        ]

        if return_code != 0:
            status = "FAILED"
            reason = (
                f"OpenCode exited with code {return_code}."
            )
        elif missing_paths:
            status = "FAILED"
            reason = (
                "OpenCode exited successfully, but the required "
                "application foundation was not created."
            )
        else:
            status = "COMPLETED"
            reason = (
                "OpenCode exited successfully and the required "
                "application foundation exists."
            )

        report = f"""# {task_id} — Implementation Report

Generated:
{datetime.now().isoformat(timespec="seconds")}

Stage:
IMPLEMENTATION

Mode:
IMPLEMENTATION

Status:
{status}

Decision:
{reason}

OpenCode exit code:
{return_code}


{output}


Git commit:
DENIED

Git push:
DENIED

Deployment:
DENIED

Destructive operations:
DENIED

## Human Acceptance

HUMAN ACCEPTED:
EMPTY
"""

        report_file.write_text(
            report,
            encoding="utf-8",
        )

        print()
        print(f"IMPLEMENTATION STATUS: {status}")
        print(
            f"Report: "
            f"{report_file.relative_to(ROOT)}"
        )

        return 0 if return_code == 0 else 2

    except Exception as error:
        print(f"IMPLEMENTATION BRIDGE ERROR: {error}")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())

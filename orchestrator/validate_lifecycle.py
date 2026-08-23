#!/usr/bin/env python3

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
TASKS = ROOT / "tasks"
REPORTS = ROOT / "reports"

VALID_STATES = {
    "NOT_STARTED",
    "PLANNING",
    "READY_FOR_IMPLEMENTATION",
    "IMPLEMENTING",
    "VERIFICATION",
    "PARTIAL",
    "BLOCKED",
    "FAILED",
    "COMPLETED",
}


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8") if path.exists() else ""


def main() -> int:
    errors = []

    for task in sorted(TASKS.glob("COUPLE-*.md")):
        task_id = task.stem

        completion = REPORTS / f"{task_id}-completion.md"
        save = REPORTS / f"{task_id}-save-point.md"
        verification = REPORTS / f"{task_id}-verification.md"

        if completion.exists():
            text = read(completion)

            required = [
                "Implemented",
                "Files Changed",
                "Verification",
                "Known Limitations",
                "Next Task",
            ]

            for item in required:
                if item.lower() not in text.lower():
                    errors.append(
                        f"{task_id}: completion missing '{item}'"
                    )

        if save.exists():
            text = read(save)

            if "Exact Next Action" not in text:
                errors.append(
                    f"{task_id}: save point missing Exact Next Action"
                )

            if "Verification" not in text:
                errors.append(
                    f"{task_id}: save point missing Verification"
                )

    if errors:
        print("LIFECYCLE VALIDATION FAILED")
        for error in errors:
            print(f"- {error}")
        return 1

    print("LIFECYCLE VALIDATION PASSED")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

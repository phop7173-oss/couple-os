#!/usr/bin/env python3
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent

MEMORY_PREFIXES = (
    "docs/",
    "reports/",
    "tasks/",
    ".project-state/",
)

MEMORY_FILES = {"PROJECT.md", "AGENTS.md"}

def changed_paths():
    r = subprocess.run(
        ["git", "status", "--short"],
        cwd=ROOT,
        text=True,
        capture_output=True,
    )
    if r.returncode != 0:
        print(r.stderr, file=sys.stderr)
        raise SystemExit(r.returncode)

    paths = []
    for line in r.stdout.splitlines():
        if len(line) < 4:
            continue

        path = line[3:].strip().strip('"')

        if " -> " in path:
            path = path.split(" -> ", 1)[1]

        paths.append(path)

    return paths

def is_memory(path):
    return (
        path in MEMORY_FILES
        or path.startswith(MEMORY_PREFIXES)
    )

def main():
    paths = changed_paths()
    implementation = [p for p in paths if not is_memory(p)]

    print("========================================")
    print(" IMPLEMENTATION GUARD")
    print("========================================")
    print(f"Changed files: {len(paths)}")
    print(f"Implementation files: {len(implementation)}")

    for path in paths:
        print(f"  {path}")

    if not paths:
        print()
        print("FAIL: no repository changes detected.")
        return 2

    if not implementation:
        print()
        print("FAIL: ONLY DOCUMENTATION / MEMORY CHANGED.")
        print("The task has not produced real implementation progress.")
        return 3

    print()
    print("PASS: real implementation files changed.")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())

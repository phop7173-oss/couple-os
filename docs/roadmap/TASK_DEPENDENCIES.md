# Couple OS — Task Dependency Map

## Purpose

This document defines the dependency order of Couple OS development.

It is a planning and dependency document.

It is NOT an implementation task.

The development team must not implement future tasks merely because they appear here.

The active `tasks/COUPLE-XXX.md` file is the only document that defines the current implementation scope.

---

# Status Semantics

## COMPLETE

The task or phase has been implemented and accepted.

Development agents MUST NOT rebuild or reimplement completed work.

Existing implementation may be inspected, reused, extended, or fixed only when required by an active task.

## FOUNDATION COMPLETE

The foundational architecture for an area is implemented and accepted.

This does NOT mean every feature in that area is complete.

Future tasks may build on the foundation.

## AI VERIFIED

Automated verification has passed.

This does NOT mean Product Owner acceptance has occurred.

## HUMAN ACCEPTED

The Product Owner has manually tested the implementation and accepted it.

This is the final acceptance state.

## NEXT

The next intended development task or phase.

It is NOT an automatic instruction to implement it.

Implementation begins only when the dedicated task is explicitly assigned.

## PLANNED

Future work.

Do not implement unless its dedicated task is explicitly assigned.

## BLOCKED

The task cannot correctly proceed because a required dependency, environment capability, product decision, or acceptance is missing.

Do not bypass the blocker.

---

# Critical Dependency Rules

1. Dependency relationships are authoritative.
2. Task numbering is organizational only.
3. Do not execute a task before its required dependencies are accepted.
4. A future task appearing in this document does not authorize implementation.
5. The active task file defines immediate implementation scope.
6. Completed tasks must not be rebuilt.
7. Existing behavior must be preserved unless the active task explicitly changes it.
8. If a dependency is missing, stop and report the dependency.
9. Do not silently invent missing requirements.
10. If architecture must change, update the relevant master documentation before proceeding.

---

# Foundation

```text
COUPLE-000
Production Application Bootstrap
        ↓
COUPLE-010
Production Application Skeleton
        ↓
COUPLE-011
Managed Authentication & PostgreSQL

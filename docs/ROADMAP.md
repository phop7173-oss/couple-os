# Couple OS — Master Roadmap

The roadmap is the authoritative definition of the product sequence.

Future task files are NOT pre-created.

OpenClaw/Orchestrator activates exactly one task at a time and generates
the task file from this roadmap.

## Rules

1. Only one implementation task may be ACTIVE.
2. The active task must have a generated `tasks/COUPLE-XXX.md`.
3. Agents implement only the active task.
4. Verification is automatic.
5. AI VERIFIED is not HUMAN ACCEPTED.
6. Human acceptance is the final product gate.
7. Only after HUMAN ACCEPTED may the Orchestrator activate the dependency's next task.
8. Future task details may be refined when activated, but scope may not be silently expanded.
9. Failed verification keeps the same task active.
10. Human CHANGE returns the same task to ANALYZING.
11. Human REJECTED returns the same task to ANALYZING.
12. BLOCKED stops autonomous progression.

---

## FOUNDATION

| Task | Objective | Dependency |
|---|---|---|
| COUPLE-000 | Production repository, architecture and engineering foundation | - |
| COUPLE-010 | Runnable Expo/mobile + backend + database + realtime foundation | COUPLE-000 |
| COUPLE-011 | Managed authentication, PostgreSQL persistence and authorization foundation | COUPLE-010 |

## PHASE 2 — APPLICATION SHELL

| Task | Objective | Dependency |
|---|---|---|
| COUPLE-012 | Couple OS Home/Dashboard and product information architecture | COUPLE-011 |
| COUPLE-013 | Stable application-wide navigation and navigation state | COUPLE-012 |

## PHASE 3 — COUPLE CORE

| Task | Objective | Dependency |
|---|---|---|
| COUPLE-014 | Couple identity and private partner-space foundation | COUPLE-013 |
| COUPLE-015 | Secure couple membership lifecycle | COUPLE-014 |

## PHASE 4 — DATES

| Task | Objective | Dependency |
|---|---|---|
| COUPLE-016 | Shared date creation and persistence | COUPLE-015 |
| COUPLE-017 | Shared date list and details | COUPLE-016 |
| COUPLE-018 | Date status and planning | COUPLE-017 |
| COUPLE-019 | Calendar and timeline | COUPLE-018 |

## PHASE 5 — MOVIE DATE

| Task | Objective | Dependency |
|---|---|---|
| COUPLE-020 | Production Movie Date creation flow | COUPLE-015 |
| COUPLE-021 | Shared Movie Date room | COUPLE-020 |
| COUPLE-022 | Authorized local media | COUPLE-021 |
| COUPLE-023 | Playback synchronization | COUPLE-022 |
| COUPLE-024 | Movie Date chat | COUPLE-023 |
| COUPLE-025 | Movie Date reactions | COUPLE-024 |
| COUPLE-026 | Movie Date session lifecycle | COUPLE-025 |

## PHASE 6 — MEMORIES

| Task | Objective | Dependency |
|---|---|---|
| COUPLE-027 | Memory foundation | COUPLE-026 |
| COUPLE-028 | Memory creation | COUPLE-027 |
| COUPLE-029 | Memory timeline | COUPLE-028 |

## PHASE 7 — COUPLE CUSTOMIZATION

| Task | Objective | Dependency |
|---|---|---|
| COUPLE-030 | Couple profile | COUPLE-014 + COUPLE-029 |
| COUPLE-031 | Couple customization | COUPLE-030 |

## PHASE 8 — DESIGN SYSTEM

| Task | Objective | Dependency |
|---|---|---|
| COUPLE-040 | Design system foundation | Functional product |
| COUPLE-041 | Reusable UI components | COUPLE-040 |
| COUPLE-042 | Asset system | COUPLE-040 + COUPLE-041 |
| COUPLE-043 | Application-wide visual polish | COUPLE-040 + 041 + 042 |
| COUPLE-044 | Accessibility and responsive QA | COUPLE-043 |

## PHASE 9 — RELIABILITY & SECURITY

| Task | Objective | Dependency |
|---|---|---|
| COUPLE-050 | Security audit | Feature complete |
| COUPLE-051 | Reliability and performance | COUPLE-050 |
| COUPLE-052 | Observability | COUPLE-051 |
| COUPLE-053 | Production infrastructure | COUPLE-052 |

## PHASE 11 — RELEASE

| Task | Objective | Dependency |
|---|---|---|
| COUPLE-054 | Release candidate and production readiness gate | COUPLE-053 |

Tasks after COUPLE-054 require Product Owner approval before being added.

---

## STATE MACHINE

BACKLOG
→ APPROVED
→ ANALYZING
→ PLANNED
→ IMPLEMENTING
→ TESTING
→ REVIEWING
→ FIXING
→ VERIFYING
→ HUMAN_REVIEW
→ ACCEPTED

Failure:

TESTING → FIXING
REVIEWING → FIXING
VERIFYING → FIXING

Human:

HUMAN_REVIEW → ACCEPTED
HUMAN_REVIEW → CHANGE → ANALYZING
HUMAN_REVIEW → REJECTED → ANALYZING
ANY SAFE STAGE → BLOCKED

Only ACCEPTED unlocks the next dependency.

---

# PERMANENT ARCHITECTURE CONSTRAINTS

These constraints apply to every roadmap phase and are not optional future
features.

## Cross-platform

Couple OS is a cross-platform product.

The product must not assume:

- Android-only behavior
- phone-only behavior
- laptop-only behavior
- permanent sender/receiver device roles

Supported client combinations should include, where technically supported:

- Web ↔ Web
- Web ↔ Android
- Web ↔ iOS
- Android ↔ Android
- Android ↔ iOS
- iOS ↔ iOS

Platform-specific implementation must remain behind platform adapters.

## Couple authorization

Couple-owned resources require:

authenticated user
→ ACTIVE couple
→ authorized resource

Pending membership must not grant access to shared couple resources.

## Equal authority

Both partners are equal participants by default.

No feature may silently create creator-only authority unless explicitly
approved as a product requirement.

## Movie Date

A Movie Date contains exactly one fixed movie.

Each device independently tracks local media and readiness.

The system must not permanently classify a device as sender or receiver.

## Quality gate

Automated verification is necessary but insufficient.

Critical cross-client journeys require human acceptance before the dependent
task is accepted.

See:

- `docs/ARCHITECTURE-ORIENTATION.md`
- `docs/PLATFORM-STRATEGY.md`
- `docs/PRODUCT-FLOWS.md`

---

# PERMANENT ARCHITECTURE CONSTRAINTS

These constraints apply to every roadmap phase and are not optional future
features.

## Cross-platform

Couple OS is a cross-platform product.

The product must not assume:

- Android-only behavior
- phone-only behavior
- laptop-only behavior
- permanent sender/receiver device roles

Supported client combinations should include, where technically supported:

- Web ↔ Web
- Web ↔ Android
- Web ↔ iOS
- Android ↔ Android
- Android ↔ iOS
- iOS ↔ iOS

Platform-specific implementation must remain behind platform adapters.

## Couple authorization

Couple-owned resources require:

authenticated user
→ ACTIVE couple
→ authorized resource

Pending membership must not grant access to shared couple resources.

## Equal authority

Both partners are equal participants by default.

No feature may silently create creator-only authority unless explicitly
approved as a product requirement.

## Movie Date

A Movie Date contains exactly one fixed movie.

Each device independently tracks local media and readiness.

The system must not permanently classify a device as sender or receiver.

## Quality gate

Automated verification is necessary but insufficient.

Critical cross-client journeys require human acceptance before the dependent
task is accepted.

See:

- `docs/ARCHITECTURE-ORIENTATION.md`
- `docs/PLATFORM-STRATEGY.md`
- `docs/PRODUCT-FLOWS.md`

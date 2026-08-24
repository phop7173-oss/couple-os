# COUPLE-018 — Date Status & Planning

## Identity

Task ID: COUPLE-018

Title: Date Status & Planning

Phase: PHASE 4 — DATES

Category: CORE PRODUCT

Priority: P0

Dependency: COUPLE-017

Status: APPROVED_FOR_IMPLEMENTATION

---

## Objective

Make shared dates actionable plans by introducing controlled status and useful planning information.

---

## Scope

Implement the minimum useful planning model:

* date status
* planned
* active
* completed
* cancelled
* notes
* date/time
* location where appropriate
* relevant planning metadata

Only include fields that are justified by the existing product specification.

---

## Status Rules

Define explicit server-side status transitions.

Do not allow arbitrary client-supplied status values.

Invalid transitions must be rejected safely.

The state model must remain extensible for future features.

---

## Shared State

Date state belongs to the couple.

Updates must be:

```text
authenticated
+
authorized couple member
+
validated operation
```

---

## UI

Provide a clear way to:

* view status
* update status where authorized
* view planning information
* understand completed/cancelled dates

Do not implement final visual polish.

---

## Persistence

All changes must use the approved PostgreSQL-compatible Drizzle architecture.

No fake state.

No silent in-memory fallback for production behavior.

---

## Realtime

Do not implement full realtime date synchronization unless required by the existing architecture.

If realtime state is touched, preserve secure couple scoping.

Full Movie Date synchronization remains a separate product milestone.

---

## Preservation

Preserve:

* Dashboard
* navigation
* Couple identity
* membership
* date creation
* date list/details
* Movie Date functionality

Every new task extends the accepted application.

---

## Out of Scope

Do NOT implement:

* calendar/timeline
* advanced budget
* memories
* movie playback
* playback synchronization
* chat
* reactions
* AI relationship features
* recommendations
* subscriptions
* payments

---

## Testing

Test:

* valid status transitions
* invalid transitions
* persistence
* authorization
* cross-couple isolation
* planning data validation
* regression of existing functionality

Run:

```text
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

---

## Manual Acceptance

```text
[ ] Date status is visible
[ ] Status can be changed correctly
[ ] Invalid transition is rejected
[ ] Planning information can be viewed
[ ] Changes persist after restart
[ ] Other couples cannot modify the date
[ ] Date list/details still work
[ ] Dashboard/navigation still work
[ ] Couple functionality still works
[ ] Existing Movie Date flow still works
[ ] No crash
```

---

## Definition of Done

Date status and minimum planning functionality are real, persisted, authorized, tested, and integrated into the existing Couple OS without regression.

## AI VERIFIED

Status: VERIFIED — 2026-08-24. Date status and planning exist end-to-end:
`dateStatusSchema` extended to PLANNED/ACTIVE/COMPLETED/CANCELLED with an
explicit server-side transition map (`dateStatusTransitions` +
`canTransitionDateStatus`, terminal COMPLETED/CANCELLED), optional `location`
planning field (max 200) on create/view, `updateDateStatus: PATCH
/dates/:id/status` in the shared contracts, couple-scoped
`DateStore.updateStatus` in both PostgreSQL and in-memory stores, server route
enforcing authenticated user → membership → validated transition (arbitrary
client statuses rejected 400 pre-persistence; illegal moves rejected 409
INVALID_STATUS_TRANSITION; unknown ≡ foreign 404 DATE_NOT_FOUND — no existence
leak), Drizzle migration 0004 (enum values + location column), mobile
`updateDateStatus` client, status on list rows, and DateDetailScreen status
card deriving actions from the shared transition map with honest error and
terminal-state notices. Dedicated tests added at every layer (transitions,
invalid transitions, authorization, cross-couple isolation, planning
validation, persistence incl. live PostgreSQL). Evidence: pnpm typecheck,
lint, test (325 passed / 22 skipped of 347), build, test:postgres (39 files /
347 passed / 0 skipped vs embedded PostgreSQL 18.4, migrations applied live,
two consecutive clean runs) — all PASS in one session. See
reports/COUPLE-018-save-point.md and reports/COUPLE-018-COMPLETION.md.

## HUMAN ACCEPTED

Must remain empty until manual Product Owner testing.


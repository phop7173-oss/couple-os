# COUPLE-015 — Couple Membership Lifecycle

## Identity

Task ID: COUPLE-015

Title: Couple Membership Lifecycle

Phase: PHASE 3 — COUPLE CORE

Category: CORE PRODUCT / SECURITY

Priority: P0

Dependency: COUPLE-014

Status: APPROVED_FOR_IMPLEMENTATION

---

## Objective

Implement the secure lifecycle required for users to become members of a couple and manage that membership.

The system must support the minimum safe lifecycle required for Couple OS without weakening authorization.

---

## Scope

Implement the necessary foundation for:

* creating/establishing couple membership
* joining a couple
* accepting membership where required
* validating membership
* leaving a couple
* membership state
* secure authorization
* membership-aware API contracts
* persistence
* relevant mobile flows

The exact invitation mechanism may follow the existing product architecture, but must not introduce insecure client-controlled membership.

---

## Membership Model

The conceptual lifecycle is:

```text
No Couple
   ↓
Membership Requested
   ↓
Pending
   ↓
Accepted
   ↓
Active Member
   ↓
Leave / Remove
   ↓
No Couple
```

Only states actually required by the approved product architecture should be implemented.

Do not create unnecessary complexity.

---

## Security Requirements

Membership operations must be authorized server-side.

Never allow the client to directly establish:

```text
user A belongs to couple X
```

without server-side validation.

Every protected operation must verify:

```text
authenticated identity
+
membership state
+
authorized operation
```

---

## Join / Accept

Implement the minimum secure mechanism required for a partner to join or accept membership.

The mechanism must:

* validate identity
* validate target couple
* prevent unauthorized access
* prevent cross-couple membership
* prevent duplicate invalid membership
* produce deterministic errors

Do not implement insecure URL-only or client-only authorization.

---

## Leave

A member must be able to leave according to the approved membership rules.

The system must safely handle:

* membership removal
* stale sessions
* access to previously authorized resources
* future authorization checks

Do not silently retain access after membership is no longer valid.

---

## Database

Persist membership state using PostgreSQL-compatible Drizzle architecture.

Use appropriate constraints/indexes where required.

Avoid unnecessary schema complexity.

Do not fake membership state.

---

## API / Contracts

Create shared contracts for membership operations.

Validate request and response data.

Client and server must use the same contract definitions where practical.

---

## Realtime

If membership state affects realtime access, ensure Socket.IO authorization reflects current membership.

A user who is no longer authorized must not continue receiving protected couple events.

Do not implement unrelated realtime features.

---

## Mobile UX

Provide the minimum functional UI required to:

* understand membership state
* join/accept when appropriate
* leave when allowed
* recover from invalid/expired membership state

Do not begin final visual polish.

---

## Preservation Requirement

This task extends the accepted application.

Preserve:

* COUPLE-012 Dashboard
* COUPLE-013 navigation
* COUPLE-014 couple identity
* authentication
* Movie Date functionality
* existing realtime foundation
* existing database foundation
* existing contracts
* existing tests

Do not rebuild accepted functionality.

---

## Out of Scope

Do NOT implement:

* full couple profile customization
* themes
* dates
* calendar
* memories
* movie playback
* chat
* reactions
* AI relationship features
* recommendations
* payments
* subscriptions
* advertising

---

## Testing Requirements

Test:

* valid membership creation/join
* valid acceptance
* valid membership lookup
* valid leave operation
* unauthorized join
* unauthorized acceptance
* unauthorized leave
* cross-couple access
* duplicate membership
* stale membership
* realtime authorization where applicable
* existing Movie Date regression behavior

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
[ ] User can see their membership state
[ ] Valid partner can join/accept
[ ] Invalid user cannot join another couple
[ ] Membership persists
[ ] Leaving works according to product rules
[ ] Removed member loses protected access
[ ] Couple space still works
[ ] Dashboard still works
[ ] Navigation still works
[ ] Existing Movie Date flow still works
[ ] No crash
```

---

## Definition of Done

COUPLE-015 is complete when:

* membership lifecycle is implemented
* membership is persisted
* server-side authorization is enforced
* cross-couple access is prevented
* realtime authorization remains safe
* mobile membership flow works
* regression tests pass
* typecheck passes
* lint passes
* build passes
* no fake membership state exists
* no out-of-scope features are introduced

---

## AI VERIFIED

Status: VERIFIED — 2026-08-23. Membership lifecycle implemented this session
(PENDING → ACTIVE via per-partner confirmation flags; join/accept + leave;
PostgreSQL migration 0003 with backfill; server routes `POST /couple/join`,
`POST /couple/leave`; mobile accept/leave flows). Evidence: pnpm typecheck,
lint, test (205 passed / 13 skipped), build, test:postgres (218 passed /
0 skipped vs embedded PostgreSQL 18.4) — all PASS in one session. Session note:
CURRENT.md had previously flagged this task as implemented; repository
inspection disproved that and the lifecycle was genuinely built in this
continuation. See reports/COUPLE-015-save-point.md and
reports/COUPLE-015-COMPLETION.md.

Re-verification: an independent continuation session (2026-08-23 ~13:41–13:42,
+06:30) reconstructed state from repository evidence and re-ran all five gates
with identical results: typecheck PASS, lint PASS, test 205 passed / 13 skipped,
build PASS, test:postgres 218 passed / 0 skipped (migrations 0000–0003 applied
live). Implementation evidence re-inspected in source (server join/leave routes,
store confirmMembership/remove, migration 0003 backfill, mobile accept/leave UI).
No new work required; task remains AI VERIFIED awaiting human acceptance.

Third verification 2026-08-23 ~14:28–14:31 (+06:30), current tree (HEAD
f2c8967): typecheck PASS, lint PASS, test 205 passed / 13 skipped, build PASS,
test:postgres 218 passed / 0 skipped (live PostgreSQL, migrations applied).
Continuation instruction requested "required source-code fixes"; none exist —
all gates green, implementation confirmed in source. No changes to app code.

Fourth verification 2026-08-23 ~16:09–16:13 (+06:30) from
`.project-state/continuation/COUPLE-015.md`: implementation re-inspected in
source with no drift; all five gates green — typecheck PASS, lint PASS,
test 231 passed / 13 skipped, build PASS, test:postgres 244 tests / 0 skipped
(live PostgreSQL, migrations applied). Higher counts reflect pre-existing in-tree
COUPLE-016-era untracked tests now running; COUPLE-015 behavior fully covered.
No new work required.

## HUMAN ACCEPTED

Must remain empty until the Product Owner manually tests the application.


# COUPLE-016 — Date Creation & Persistence

## Identity

Task ID: COUPLE-016

Title: Date Creation & Persistence

Phase: PHASE 4 — DATES

Category: CORE PRODUCT

Priority: P0

Dependency: COUPLE-015

Status: APPROVED_FOR_IMPLEMENTATION

---

## Objective

Allow an authorized couple to create real shared dates and persist them safely.

---

## Scope

Implement:

* date domain model
* date creation
* validation
* authenticated authorization
* PostgreSQL persistence
* shared API contracts
* mobile creation flow
* loading/error states
* regression protection

Minimum useful date fields may include:

* title/name
* date/time
* type/category where justified
* notes
* location where justified
* status foundation

Do not overbuild the schema.

---

## Authorization

Only members of the authorized couple may create a date for that couple.

Never trust a client-supplied couple ID without server-side membership verification.

---

## Persistence

Use:

* PostgreSQL-compatible database
* Drizzle ORM
* migrations
* shared validation/contracts

No fake persistence.

No in-memory replacement for production database behavior.

---

## UI

The creation experience must fit the existing Couple OS application.

Do not start application-wide visual polish.

Provide clear:

* form
* validation
* loading
* success
* failure
* empty/recovery states

---

## Preservation

Preserve all accepted previous functionality, especially:

* Dashboard
* navigation
* Couple identity
* membership
* Movie Date

---

## Out of Scope

Do NOT implement:

* calendar
* advanced planning
* budget system
* memories
* movie playback
* chat
* reactions
* recommendations
* AI features

---

## Testing

Test:

* valid date creation
* validation failures
* authorization failures
* persistence
* couple isolation
* duplicate/request edge cases where relevant
* regression of existing features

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
[ ] Create Date opens
[ ] Valid date can be created
[ ] Invalid data is rejected clearly
[ ] Created date persists after restart
[ ] Other couples cannot access it
[ ] Dashboard remains functional
[ ] Navigation remains functional
[ ] Movie Date remains functional
[ ] No crash
```

---

## Definition of Done

Real shared date creation and persistence work securely, tests pass, and all previously accepted functionality remains intact.

## AI VERIFIED

Must be completed by the development agent.

## HUMAN ACCEPTED

Must remain empty until manual Product Owner testing.


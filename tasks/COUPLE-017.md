# COUPLE-017 — Date List & Details

## Identity

Task ID: COUPLE-017

Title: Date List & Details

Phase: PHASE 4 — DATES

Category: CORE PRODUCT

Priority: P0

Dependency: COUPLE-016

Status: APPROVED_FOR_IMPLEMENTATION

---

## Objective

Allow couples to securely view their shared dates.

---

## Scope

Implement:

* authenticated date list
* date details
* secure couple-scoped queries
* loading state
* empty state
* error state
* basic navigation between list and details

Do not implement advanced calendar/planning yet.

---

## Authorization

Only dates belonging to the authenticated user's authorized couple may be returned.

Never accept client-supplied ownership as authorization.

---

## UI

The Dates area should feel like a natural Couple OS feature.

The empty state should explain that the couple has no dates yet and provide the appropriate route to create one.

Do not begin final visual-polish phase.

---

## Preservation

Preserve:

* Dashboard
* navigation
* Couple identity
* membership
* date creation
* Movie Date

---

## Out of Scope

Do NOT implement:

* calendar
* timeline
* advanced planning
* budget
* memories
* movie playback
* chat
* reactions
* AI recommendations

---

## Testing

Test:

* list retrieval
* details retrieval
* empty state
* invalid date access
* cross-couple isolation
* loading/error behavior where testable
* existing regression suite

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
[ ] Dates opens
[ ] Empty state works
[ ] Existing dates appear
[ ] Date details open
[ ] Correct date information appears
[ ] Unauthorized date cannot be opened
[ ] Loading state works
[ ] Error state works
[ ] Date creation still works
[ ] Dashboard/navigation still work
[ ] Movie Date still works
```

---

## Definition of Done

Couples can securely list and inspect their dates with correct states and no regression.

## AI VERIFIED

Must be completed by the development agent.

## HUMAN ACCEPTED

Must remain empty until manual Product Owner testing.


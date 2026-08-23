# COUPLE-013 — Application Navigation

## Identity

Task ID: COUPLE-013

Title: Application Navigation

Phase: PHASE 2 — COUPLE OS APPLICATION SHELL

Category: PRODUCT FOUNDATION

Priority: P0

Dependency: COUPLE-012

Status: APPROVED_FOR_IMPLEMENTATION

---

## Objective

Establish stable application-wide navigation for Couple OS.

The navigation system must connect the main product areas while preserving the existing accepted Couple OS application shell, authentication boundary, Movie Date functionality, and all previously accepted behavior.

---

## Product Context

Couple OS is a private shared digital space for couples.

The primary application areas are:

* Home / Dashboard
* Cinema
* Dates
* Memories
* Couple
* Settings

Movie Date is a feature inside Couple OS Cinema. It is not the entire application.

---

## Scope

Implement:

* application-wide navigation
* Home/Dashboard entry
* Cinema entry
* Dates entry
* Memories entry
* Couple entry
* Settings entry
* active navigation state
* navigation loading behavior
* navigation error handling
* authentication-aware navigation boundary
* deep-link-ready route structure
* stable route naming
* preservation of existing Movie Date routes and functionality

---

## Navigation Structure

The logical structure should be:

```text
Couple OS
│
├── Home
│
├── Cinema
│   └── Movie Date
│
├── Dates
│
├── Memories
│
├── Couple
│
└── Settings
```

The exact UI/navigation implementation may follow the approved Expo/React Native architecture.

Do not introduce unnecessary navigation abstractions.

---

## Requirements

### 1. Home

Home must be a stable primary destination.

The existing COUPLE-012 Dashboard must remain accessible.

### 2. Cinema

Cinema must be a stable application destination.

The existing Movie Date functionality must remain reachable from Cinema.

Do not rebuild Movie Date.

### 3. Dates

Create the navigation destination required for the future Dates feature.

Do not implement the complete Dates product in this task.

### 4. Memories

Create the navigation destination required for the future Memories feature.

Do not implement the Memories product in this task.

### 5. Couple

Create the navigation destination required for the Couple identity and membership work.

Do not implement the complete Couple Core in this task.

### 6. Settings

Create a stable Settings destination.

Do not implement unnecessary settings functionality.

---

## Authentication Boundary

Navigation must respect the existing authentication architecture.

Unauthenticated users must not gain access to protected Couple OS areas.

Do not create custom authentication.

Do not create fake authentication.

Do not weaken authorization.

---

## Deep-Link Readiness

Routes must have stable names/structure suitable for future deep links.

Do not implement a complete deep-linking system unless required by the existing Expo architecture.

The structure must not require an architectural rewrite when deep links are later introduced.

---

## Loading / Error States

Navigation must have predictable behavior during:

* application startup
* authentication resolution
* route loading
* navigation failure

Do not create fake success states.

Errors must be handled safely and visibly.

---

## Preservation Requirement

This task extends the accepted application.

Preserve:

* COUPLE-012 functionality
* authentication behavior
* existing Movie Date behavior
* existing API contracts
* existing realtime foundation
* existing database behavior
* existing tests
* existing security boundaries

Do not rewrite accepted functionality unnecessarily.

---

## Out of Scope

Do NOT implement:

* Couple membership
* Couple invitations
* Date creation
* Calendar
* Memories
* Movie playback
* playback synchronization
* chat
* reactions
* recommendation systems
* AI relationship features
* subscriptions
* payments
* production infrastructure

---

## Testing Requirements

Add or update tests for:

* navigation destinations
* active navigation state
* authentication-aware navigation
* route preservation
* Movie Date route accessibility
* invalid navigation/error behavior where applicable

Run:

```text
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

---

## Manual Acceptance

The Product Owner must verify:

```text
[ ] App launches
[ ] Dashboard remains accessible
[ ] Home navigation works
[ ] Cinema navigation works
[ ] Dates navigation works
[ ] Memories navigation works
[ ] Couple navigation works
[ ] Settings navigation works
[ ] Existing Movie Date flow remains accessible
[ ] Back navigation works
[ ] No navigation crash
[ ] No broken route
[ ] No unauthorized protected-area access
```

---

## Definition of Done

COUPLE-013 is complete when:

* navigation structure is implemented
* all required application areas are reachable
* existing functionality is preserved
* Movie Date remains accessible
* authentication boundaries remain intact
* tests pass
* typecheck passes
* lint passes
* build passes
* no out-of-scope features are introduced

---

## AI VERIFIED

Completed by the development agent on 2026-08-20.

- `pnpm typecheck` — PASSED (all workspace projects)
- `pnpm lint` — PASSED
- `pnpm test` — PASSED (141 passed, 4 skipped PostgreSQL tests, matching baseline)
- `pnpm build` — PASSED (packages + server)
- `pnpm build:mobile` — PASSED (Expo export; `+not-found` route present in bundle)

Implemented:

- stable route table (`appRoutes`) consumed by screens/quick-actions
- active navigation state resolution (`activeAreaForPath`)
- authentication-aware navigation boundary (`requiresAuth` model + `AuthGate`)
- navigation loading behavior (root `SuspenseFallback` → `RouteLoadingScreen`)
- navigation error handling (root `ErrorBoundary` → `RouteErrorScreen`)
- `+not-found` route for invalid/deep-link destinations
- existing Movie Date routes and functionality preserved

## HUMAN ACCEPTED

Must remain empty until the Product Owner manually tests the application.


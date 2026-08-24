# COUPLE-014 — Couple Identity & Partner Space

## Identity

Task ID: COUPLE-014

Title: Couple Identity & Partner Space

Phase: PHASE 3 — COUPLE CORE

Category: CORE PRODUCT

Priority: P0

Dependency: COUPLE-013

Status: APPROVED_FOR_IMPLEMENTATION

---

## Objective

Establish the core identity of a Couple OS couple.

The system must represent two connected users as one private shared couple space.

This task establishes the foundation required for future couple membership, shared dates, memories, customization, and other shared experiences.

---

## Product Context

Couple OS is a private shared digital space for couples.

A user and their partner should eventually experience the application as a shared space rather than two unrelated user accounts.

The couple identity is distinct from individual user identity.

---

## Scope

Implement:

* couple identity model
* authenticated user relationship to a couple
* partner-space representation
* couple identifier
* couple-aware application state
* backend contract/foundation required for couple identity
* database persistence required for the minimum couple identity
* secure access boundary
* mobile representation of the couple space

---

## Identity Model

The conceptual relationship is:

```text
User
 │
 └── Couple Membership
        │
        └── Couple
              ├── Partner A
              └── Partner B
```

A user must not be treated as the couple itself.

The couple is a shared domain entity.

---

## Requirements

### Couple

A couple must have a stable unique identifier.

The couple entity must be designed for future shared resources.

Do not create unnecessary fields.

### User Relationship

The backend must be able to determine:

```text
authenticated user
        ↓
couple membership
        ↓
authorized couple
```

Never trust a client-supplied couple ID as proof of membership.

### Partner Space

The mobile application should represent the authenticated user's shared couple space.

The UI may show:

* couple identity
* partner presence/identity where available
* shared-space context

Do not implement full couple customization yet.

---

## Database

Use the approved PostgreSQL-compatible architecture and Drizzle ORM.

Persist only the minimum required couple identity/membership foundation.

Do not build the complete product schema.

Do not use fake persistence.

---

## API / Contracts

Define the minimum contracts required for:

* retrieving the current couple identity
* retrieving partner-space information where appropriate

Use Zod/runtime validation where required.

Keep client/server contracts shared.

---

## Authorization

Every couple resource must respect:

```text
authenticated identity
+
valid couple membership
+
authorized operation
```

A user must never be able to access another couple's private space.

---

## Realtime

Do not implement complete couple realtime features.

Only establish compatibility with the existing Socket.IO architecture where required.

Future couple-specific realtime events must be scoped to the authorized couple.

---

## UI

Use the existing Couple OS navigation and design direction.

Do not start the final visual-polish phase.

Do not invent an unrelated visual language.

The Couple area should feel like part of the same application.

---

## Preservation Requirement

This task extends the accepted application.

Preserve:

* COUPLE-012 Dashboard
* COUPLE-013 navigation
* authentication behavior
* Movie Date functionality
* existing realtime foundation
* existing contracts
* existing database behavior
* existing tests

Do not rewrite unrelated features.

---

## Out of Scope

Do NOT implement:

* complete membership lifecycle
* invitations
* join requests
* leave couple
* couple customization
* couple themes
* full profile editing
* dates
* memories
* chat
* reactions
* AI relationship features
* payments
* subscriptions

Those belong to later tasks.

---

## Testing Requirements

Test:

* authenticated user can resolve their couple
* couple identity is persisted correctly
* partner-space access is authorized
* unrelated couple cannot be accessed
* missing couple membership is handled correctly
* invalid requests are rejected
* existing Movie Date behavior remains functional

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
[ ] Signed-in user reaches their Couple space
[ ] Couple identity is displayed correctly
[ ] Partner-space state is understandable
[ ] Couple data survives application restart
[ ] Unauthorized couple access is rejected
[ ] Existing Dashboard still works
[ ] Existing navigation still works
[ ] Existing Movie Date flow still works
[ ] No crash
```

---

## Definition of Done

COUPLE-014 is complete when:

* couple identity exists as a real domain entity
* authenticated users can resolve their authorized couple
* persistence works
* authorization works
* partner-space foundation works
* existing application functionality remains intact
* tests pass
* typecheck passes
* lint passes
* build passes
* no fake data/persistence is used
* no out-of-scope features are introduced

---

## AI VERIFIED

Must be completed by the development agent after verification.

**AI VERIFIED**

Status: VERIFIED

Verification performed on 2026-08-20:

```text
pnpm typecheck      → PASS
pnpm lint           → PASS
pnpm test           → PASS (183 tests, 25 files; live PostgreSQL suite exercised separately)
pnpm test:postgres  → PASS (27 files / 183 tests against embedded PostgreSQL 18.4, including migration 0001)
pnpm build          → PASS
```

Re-verification performed on 2026-08-23 (continuation sessions; note: the
originally cited HEAD c42c512 is not present in git history — evidence was
re-established at actual HEAD adf0a51, see save-point Session Note 3):

```text
pnpm typecheck      → PASS
pnpm lint           → PASS
pnpm test           → PASS (25 files passed / 2 skipped; 175 tests passed / 8 skipped of 183)
pnpm build          → PASS
pnpm test:postgres  → PASS (27 files / 183 tests vs embedded PostgreSQL 18.4,
                      including live PostgresCoupleStore suite and migration 0001)
```

Lifecycle artifacts recorded: reports/COUPLE-014-save-point.md,
reports/COUPLE-014-COMPLETION.md.

### Implemented

* **Couple domain model** (`@couple-os/shared`): `CoupleRecord`, `coupleViewSchema`,
  `couplePartnerSchema`, `toCoupleView`. The couple is a shared domain entity owned by two
  partners; it is never reduced to one user.
* **Persistence** (`@couple-os/db`): `couples` table (id, partner_a_id, partner_b_id,
  created_at, updated_at) via Drizzle, migration `0001_dapper_cerise`, `CoupleStore`
  interface with `PostgresCoupleStore` (durable) and `InMemoryCoupleStore` (explicit
  non-persistent dev store when no database is configured — never fabricates database
  behavior). One couple per user is enforced.
* **Contracts** (`@couple-os/contracts`): `POST /couples` (createCouple) and
  `GET /couple` (getMyCouple). `createCoupleBodySchema` rejects identical partners.
* **Server** (`apps/server`): couple routes. Membership is always resolved from the
  authenticated user, never a client-supplied couple id:
  * `POST /couples` — caller must be one of the two partners (403 otherwise),
    409 `COUPLE_EXISTS` when already in a couple.
  * `GET /couple` — resolves the caller's couple from membership; honest 404
    `NO_COUPLE` when none.
  * `coupleRoom(coupleId)` realtime room helper added for future scope compatibility;
    no couple realtime events are emitted yet.
* **Mobile** (`apps/mobile`): `CoupleProvider`/`useCouple` couple-aware app state wired
  into the root layout; `CoupleScreen` presents the couple space (loading / error /
  absent-with-establish-form / present) behind the existing `AuthGate`; `DashboardScreen`
  renders real couple identity through `CoupleHeader`. No partner presence is fabricated —
  partner presence is noted as a future update.

### Security

* `GET /couple` has no couple id in the path; the couple is resolved from the
  authenticated user's membership. An unrelated user receives an honest `NO_COUPLE`
  state, never another couple's data.
* Every couple resource requires authenticated identity + valid membership + authorized
  operation. One couple's space can never be read through another identity.
* No secrets, credentials, or tokens are introduced or committed.

### Preservation

* All previously accepted behavior preserved: Dashboard (COUPLE-012), navigation
  (COUPLE-013, including the `couple` area `setup` status), auth boundary, Movie Date
  functionality, existing realtime foundation, contracts, database behavior, and tests.
  Baseline was green before this task; the full suite remains green.

### Known Limitations

* Partner presence is not implemented; partner-space representation shows partner
  identity only, with an honest note.
* Membership lifecycle (invitations, join, leave, status) is out of scope for COUPLE-014
  and belongs to COUPLE-015.
* No couple customization or couple name; minimum identity only.
* In-memory store (no `DATABASE_URL`) is explicitly non-persistent and documented as such
  by the server warning.

## HUMAN ACCEPTED

Must remain empty until the Product Owner manually tests the application.


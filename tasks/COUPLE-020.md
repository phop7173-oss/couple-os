# Couple OS — COUPLE-020

## Identity

Task ID: COUPLE-020
Title: Product Movie Date Creation
Phase: Phase 5 — Movie Date
Category: Product / Movie Date
Priority: High
Status: AI VERIFIED (awaiting human acceptance)
Dependency: COUPLE-015

## Objective

Provide the production Movie Date creation flow using the existing Couple OS foundation.

## User Problem

Couples need a reliable way to create a shared Movie Date session rather than relying on unfinished or placeholder behavior.

## Product Context

Movie Date functionality must extend the existing authentication, persistence, couple, and product foundations.

Do not rebuild existing foundations.

## Scope

### In Scope

- Production Movie Date creation flow.
- Required validation.
- Couple authorization.
- Persistence using existing architecture.
- Navigation into the resulting Movie Date experience.
- Appropriate loading, error, and network handling.

### Out of Scope

- Movie Date room synchronization.
- Local media implementation.
- Playback synchronization.
- Chat and reactions.
- Unrelated architecture changes.

## Acceptance Criteria

1. An authorized couple can create a Movie Date.
2. Creation persists through the existing backend/data architecture.
3. Invalid or unauthorized creation is rejected safely.
4. The created Movie Date can enter the next product flow.
5. Verification gates pass.

## Technical Context

Reuse existing authentication, couple identity, persistence, contracts, navigation, and API abstractions.

## Dependencies

- COUPLE-015

## Risks

- Security: enforce couple authorization.
- Privacy: prevent cross-couple access.
- Data: maintain consistent persistence.
- Regression: preserve existing date/auth behavior.
- Performance: avoid unnecessary polling or duplicate requests.

## Implementation Requirements

- Preserve existing functionality.
- Use existing architecture where possible.
- No fake persistence.
- No unrelated rewrites.
- No silent scope expansion.
- Do not upgrade dependencies unnecessarily.

## Verification Plan

- Typecheck
- Lint
- Unit tests
- Integration tests
- Build
- PostgreSQL tests where relevant
- Real-device/manual test where relevant

## Human Acceptance

### Expected

PENDING

### Actual

PENDING

### Result

PENDING

## Handoff

### Agent

OpenCode (implementation + verification)

### Work Performed

Implemented and verified the production Movie Date creation flow as
couple-authorized creation: the create body is name-only, the server resolves
the owning couple from the authenticated user's membership and derives both
partners, users without a couple receive an honest 404 NO_COUPLE, and
invalid/unauthorized creation is rejected safely. Mobile provides a name-only
create flow gated by couple state, join-by-id, deep-link entry, inline server
rejection, and readiness/start. Fixed two verification blockers:
`MovieDateReadinessScreen.test.tsx` `findByButton` traversed
`instance.props.children` instead of rendered `instance.children`; and
`apps/server/test/auth.test.ts` was not updated for the new couple requirement
so it regressed and now establishes the couple before creating.

### Files Changed

apps/mobile/app/movie-date.tsx; apps/mobile/src/screens/MovieDateReadinessScreen.tsx;
apps/mobile/src/screens/MovieDateReadinessScreen.test.tsx (new); apps/server/src/app.ts;
apps/server/src/routes/movie-dates.ts; apps/server/test/auth.test.ts;
apps/server/test/movie-dates.test.ts; apps/server/test/movie-date-realtime.test.ts;
apps/mobile/src/lib/api.movie-date.test.ts; packages/contracts/src/http.ts;
packages/contracts/test/contracts.test.ts; reports/COUPLE-020-*.md (new);
.project-state/CURRENT.md.

### Tests

pnpm typecheck · pnpm lint · pnpm test · pnpm build · pnpm test:postgres — all PASS.

### Evidence

All five verification gates green in one session: typecheck PASS, lint PASS,
test 354 passed / 22 skipped, build PASS, test:postgres 376 passed / 0 skipped
vs embedded PostgreSQL 18.4. Details in reports/COUPLE-020-save-point.md.

### Problems

Two test defects found and fixed (see Work Performed). No remaining problems.

### Decisions

Kept existing architecture; couple-authorized creation is the single ownership
source of truth, never accepting partner/couple ids from the client. No schema
change, no new dependencies, no fake persistence.

### Next Step

Product Owner manual acceptance of the Movie Date creation flow, then COUPLE-021.

## Final Status

AI VERIFIED: YES
HUMAN ACCEPTED: PENDING

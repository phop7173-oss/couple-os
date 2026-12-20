# Couple OS — COUPLE-021

## Identity

Task ID: COUPLE-021
Title: Movie Date Room
Phase: Phase 5 — Movie Date
Category: Product / Realtime
Priority: High
Status: AI VERIFIED (awaiting human acceptance)
Dependency: COUPLE-020

## Objective

Provide the shared Movie Date room where both authorized partners can participate in the same Movie Date session.

## User Problem

A Movie Date must become a shared couple experience rather than an isolated session belonging to only one user.

## Product Context

The room must use the existing couple identity, authentication, backend, persistence, and realtime foundations.

## Scope

### In Scope

- Shared Movie Date room.
- Authorized partner access.
- Shared session state required by the room.
- Reconnect behavior.
- Error and network handling.
- Regression coverage.

### Out of Scope

- Local media implementation.
- Playback synchronization.
- Chat.
- Reactions.
- Session lifecycle beyond what is required for the room.

## Acceptance Criteria

1. Both authorized partners can enter the same Movie Date room.
2. Unauthorized users cannot access the room.
3. Shared room state remains consistent between partners.
4. Reconnect and network failure are handled safely.
5. Verification gates pass.

## Technical Context

Reuse existing realtime, authentication, couple authorization, persistence, API, and mobile architecture.

## Dependencies

- COUPLE-020

## Risks

- Security: enforce room authorization.
- Privacy: prevent cross-couple room access.
- Data: prevent inconsistent shared state.
- Regression: preserve existing realtime behavior.
- Performance: avoid unnecessary synchronization traffic.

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

Both authorized partners enter the same Movie Date room and see each other's
live presence; leaving or a disconnect removes presence; reconnecting restores
it; a non-member is rejected and never sees presence.

### Actual

PENDING

### Result

PENDING

## Handoff

### Agent

OpenCode (implementation + verification)

### Work Performed

Implemented the shared Movie Date room by adding server-authoritative room
presence as the shared session state, reusing the existing realtime,
authorization, contracts, and mobile architecture. A new `RoomPresenceTracker`
records which authenticated partners are currently connected inside each
`movie-date:<id>` room; membership is re-checked server-side on every join and
removed on disconnect. Join acknowledgements now carry the room's presence so
a joining/reconnecting socket resyncs immediately, and a `room:presence` event
is broadcast to the other partner. Mobile renders a shared "THE ROOM" presence
summary and an in-room indicator per partner, preserving the existing reconnect
banner, re-join/resync, and non-member rejection behavior.

### Files Changed

packages/shared/src/movie-date.ts; packages/shared/src/index.ts;
packages/shared/test/movie-date.test.ts; packages/contracts/src/events.ts;
packages/contracts/src/index.ts; packages/contracts/test/contracts.test.ts;
apps/server/src/realtime/index.ts; apps/server/src/realtime/presence.ts (new);
apps/server/test/presence.test.ts (new); apps/server/test/movie-date-realtime.test.ts;
apps/mobile/src/screens/MovieDateReadinessScreen.tsx;
apps/mobile/src/screens/MovieDateReadinessScreen.test.tsx;
reports/COUPLE-021-*.md (new); .project-state/CURRENT.md.

### Tests

pnpm typecheck · pnpm lint · pnpm test · pnpm build · pnpm test:postgres — all PASS.

### Evidence

All five verification gates green in one session: typecheck PASS, lint PASS,
test 371 passed / 22 skipped, build PASS, test:postgres 393 passed / 0 skipped
vs embedded PostgreSQL 18.4. Details in reports/COUPLE-021-save-point.md.

### Problems

Three test issues found and fixed (cross-room socket pollution in shared
realtime tests → fresh per-test sockets; non-deterministic presence ordering
→ sorted snapshot; a contracts-test assertion that misread schema behavior).
No remaining problems.

### Decisions

Presence is server-authoritative only; a joining socket learns state from the
join ack and a pre-existing partner is told via a `room:presence` broadcast to
the rest of the room. Presence is emitted from the connection handler (where
socket/io live) rather than the HTTP-route broadcaster. No new dependencies,
no schema change, no fake persistence.

### Next Step

Product Owner manual two-client acceptance of the shared Movie Date room, then
COUPLE-022.

## Final Status

AI VERIFIED: YES
HUMAN ACCEPTED: PENDING

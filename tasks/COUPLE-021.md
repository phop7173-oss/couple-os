# Couple OS — COUPLE-021

## Identity

Task ID: COUPLE-021
Title: Movie Date Room
Phase: Phase 5 — Movie Date
Category: Product / Realtime
Priority: High
Status: PLANNED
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

PENDING

### Actual

PENDING

### Result

PENDING

## Handoff

### Agent

PENDING

### Work Performed

PENDING

### Files Changed

PENDING

### Tests

PENDING

### Evidence

PENDING

### Problems

PENDING

### Decisions

PENDING

### Next Step

PENDING

## Final Status

AI VERIFIED:
HUMAN ACCEPTED:

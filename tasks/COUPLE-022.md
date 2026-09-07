# Couple OS — COUPLE-022

## Identity

Task ID: COUPLE-022
Title: Authorized Local Media
Phase: Phase 5 — Movie Date
Category: Product / Media
Priority: High
Status: AI VERIFIED (awaiting human acceptance)
Dependency: COUPLE-021

## Objective

Allow the authorized user to select and use permitted local media within a Movie Date session.

## User Problem

Couples need a practical way to provide the media source for their shared Movie Date without exposing unauthorized local files or introducing unnecessary media infrastructure.

## Product Context

Media access must remain explicitly authorized and compatible with the existing Movie Date room.

## Scope

### In Scope

- Authorized local media selection/access.
- Media validation required by the existing platform.
- Integration with the Movie Date room.
- Permission/error handling.
- Unsupported or unavailable media handling.

### Out of Scope

- General file-management features.
- Unauthorized media access.
- Cloud media infrastructure unless required by the existing architecture.
- Playback synchronization implementation.

## Acceptance Criteria

1. Authorized users can select supported local media.
2. Unsupported or unavailable media is rejected safely.
3. Media access respects platform permissions and couple/session authorization.
4. The selected media can be provided to the Movie Date playback layer.
5. Verification gates pass.

## Technical Context

Reuse the existing mobile/media and Movie Date architecture.

Do not introduce a new media framework or dependency unless the active implementation genuinely requires it.

## Dependencies

- COUPLE-021

## Risks

- Security: enforce authorization and platform permissions.
- Privacy: do not expose unrelated local media.
- Data: avoid unnecessary media persistence.
- Regression: preserve existing mobile flows.
- Performance: avoid unnecessary media copying or processing.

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
- Integration tests where relevant
- Build
- Real-device/manual media test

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

Implemented Authorized Local Media as a purely local, client-side feature on
top of the existing (COUPLE-020/021) Movie Date readiness flow, reused without
rewriting it. Only an authenticated user inside an already-authorized Movie
Date can reach the media action (it renders inside the active readiness view,
already gated by AuthGate and the server-authoritative room join/authorization).

Added a smallest typed `LocalMediaSource` (`uri`, `mimeType`, `filename`,
`duration`) plus an injectable `LocalMediaSection` ("Select local media") inside
the readiness view. Selection uses the official Expo platform picker
(`expo-image-picker`, restricted to `['videos']`, with permission requested up
front only when needed); a pure validator rejects unsupported/invalid assets
and a `LocalMediaPlayer` (`expo-video`) plays the single currently selected
local asset on-device only.

Every outcome surfaces a clear state: LOADING "Selecting media…", SUCCESS
(visibly identified + playable), CANCELLED (returns to Movie Date), PERMISSION
DENIED (explains + retry), UNSUPPORTED, and INVALID/UNAVAILABLE. Repeated
selection is prevented while a picker is in flight, and while shared
readiness/start actions are busy. The filesystem is never enumerated, no
arbitrary paths are accepted, nothing is uploaded, nothing is transmitted to
the server, and there is no playback synchronization and no database or media
persistence.

### Files Changed

Modified: apps/mobile/package.json (added `expo-image-picker`, `expo-video`);
pnpm-lock.yaml; apps/mobile/app.json (media plugins + photo-library permission
message); apps/mobile/src/screens/MovieDateReadinessScreen.tsx (additive
LocalMediaSection slot in the active view);
apps/mobile/src/testing/expo-image-picker.ts (new test stub);
apps/mobile/src/testing/expo-video.ts (new test stub); vitest.probe.config.ts
(new resolver aliases for the two stub modules); tasks/COUPLE-022.md;
reports/COUPLE-022-*.md (new); .project-state/CURRENT.md.
Added: apps/mobile/src/lib/localMedia.ts;
apps/mobile/src/components/LocalMediaSection.tsx;
apps/mobile/src/components/LocalMediaPlayer.tsx;
apps/mobile/src/lib/localMediaPicker.ts;
apps/mobile/src/lib/localMedia.test.ts;
apps/mobile/src/lib/localMediaPicker.test.ts;
apps/mobile/src/components/LocalMediaSection.test.tsx.

### Tests

pnpm typecheck · pnpm lint · pnpm test · pnpm build · pnpm test:postgres ·
pnpm build:mobile — all PASS.

### Evidence

All verification gates green in one session: typecheck PASS, lint PASS,
`pnpm test` 416 passed / 23 skipped, build PASS, `pnpm test:postgres` 439
passed / 0 skipped vs embedded PostgreSQL, `pnpm build:mobile` (expo export)
PASS. New focused tests cover picker success, supported-media acceptance,
unsupported rejection, permission denial, cancellation, invalid/unavailable,
media reaching playback, repeated-selection prevention, and preserved Movie
Date authorization. Details in reports/COUPLE-022-save-point.md.

### Problems

Two test-authoring defects found and fixed (Array `.toContain` exact-match vs.
needed substring joined text; and `handleSelect` needed an explicit `disabled`
guard). No remaining implementation problems.

### Decisions

Local media stays fully local: no server/contract/API changes, no upload, no
cloud, no database/media persistence, no playback synchronization. Selection is
gated only at the authorized readiness view the user must already have entered
through the server-authoritative Movie Date flow. Chose `expo-image-picker`
(videos only) and `expo-video` — both official, both the Expo SDK 57-bundled
compatible versions (`~57.0.14`, `~57.0.3`) — with node-safe test stubs and
resolver aliases, mirroring the existing test-harness convention. The selected
`LocalMediaSource` is client-side playback state only.

### Next Step

Product Owner manual two-client acceptance (USER A selects local media,
verifies permission behavior and that it becomes the playback source, tries
unsupported media, cancels, and confirms the Movie Date stays usable; USER B
joins, confirms shared Movie Date behavior still works and does NOT receive
A's local media / no upload), then COUPLE-023.

## Final Status

AI VERIFIED: YES
HUMAN ACCEPTED: PENDING

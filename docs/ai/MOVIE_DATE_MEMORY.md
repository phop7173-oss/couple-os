# Couple OS — Movie Date Persistent Development Memory

> This file is the durable engineering memory for the entire Movie Date
> feature. Do NOT rely on conversation history to reconstruct this architecture.
>
> Source of truth hierarchy:
>
> 1. Actual source code
> 2. Tests
> 3. Verification evidence
> 4. Git history
> 5. `docs/ROADMAP.md`
> 6. Task files
> 7. This persistent Movie Date memory
> 8. Conversation history

---

# 1. PRODUCT VISION

Movie Date is a core Couple OS experience for couples, especially LDR
couples.

It is NOT a generic video player and NOT a messaging application.

The Movie Date experience is built around:

- a shared date created by the couple;
- an authorized Movie Date room;
- locally supplied media;
- synchronized playback;
- later chat;
- later reactions;
- later session lifecycle;
- eventually memories derived from completed dates.

The feature must remain inside Couple OS's existing authentication,
couple-membership, date, realtime, mobile and backend architecture.

---

# 2. MASTER MOVIE DATE ROADMAP

The authoritative sequence is defined by `docs/ROADMAP.md`.

## Phase 5 — Movie Date

COUPLE-020
→ Production Movie Date creation flow
→ dependency: COUPLE-015

COUPLE-021
→ Shared Movie Date room
→ dependency: COUPLE-020

COUPLE-022
→ Authorized local media
→ dependency: COUPLE-021

COUPLE-023
→ Playback synchronization
→ dependency: COUPLE-022

COUPLE-024
→ Movie Date chat
→ dependency: COUPLE-023

COUPLE-025
→ Movie Date reactions
→ dependency: COUPLE-024

COUPLE-026
→ Movie Date session lifecycle
→ dependency: COUPLE-025

Then:

COUPLE-027+
→ Memories foundation and memory features.

Do NOT reorder these tasks casually.

Do NOT implement future Movie Date layers early.

Only the active task may be implemented.

---

# 3. CURRENT DEVELOPMENT POSITION

As of the current save point:

COUPLE-020 = COMPLETED
COUPLE-021 = COMPLETED
COUPLE-022 = COMPLETED + HUMAN ACCEPTED
COUPLE-023 = FIXING (real-device sync fix applied, AI VERIFIED, awaiting re-test)
COUPLE-024 = BLOCKED (until COUPLE-023 accepted)

COUPLE-023 real-device status:

- First two-client test: local media selection/play/pause/seek PASS on both
  devices; local-media privacy PASS (A's media not visible to B, no
  sharing/upload).
- PLAYBACK SYNCHRONIZATION FAILED: play/pause/seek all fail in both directions.
- Root cause fixed: remote-apply echo-suppression feedback loop in
  `LocalMediaPlayer` (single-shot boolean suppression clear too early; a remote
  apply emits a BURST of async native echoes — seek `timeUpdate` + play/pause
  `playingChange` — and later echoes were re-broadcast as local actions).
- Fix: time-based suppression window (`applyingRemoteUntilRef`, 3000ms) opened
  before each player-changing remote apply; both `playingChange` and
  `timeUpdate` handlers suppress the whole async echo burst.
- Status: AI VERIFIED (all six gates pass); HUMAN re-acceptance pending a
  successful two-device re-test.

The repository lifecycle validator currently passes.

---

# 4. ARCHITECTURE PRINCIPLE

Movie Date must be implemented incrementally.

The architecture is intentionally layered:

AUTHENTICATION
    ↓
COUPLE MEMBERSHIP
    ↓
DATE / MOVIE DATE CREATION
    ↓
AUTHORIZED MOVIE DATE ROOM
    ↓
AUTHORIZED LOCAL MEDIA
    ↓
PLAYBACK SYNCHRONIZATION
    ↓
CHAT
    ↓
REACTIONS
    ↓
SESSION LIFECYCLE
    ↓
MEMORIES

Each layer builds on the previous accepted layer.

Do NOT combine multiple layers into one implementation.

Do NOT redesign the entire Movie Date system when implementing one task.

---

# 5. EXISTING MOVIE DATE FOUNDATION

Existing Movie Date implementation is distributed across:

Mobile:

- `apps/mobile/app/movie-date.tsx`
- `apps/mobile/src/screens/MovieDateReadinessScreen.tsx`
- `apps/mobile/src/components/LocalMediaSection.tsx`
- `apps/mobile/src/components/LocalMediaPlayer.tsx`
- `apps/mobile/src/lib/localMedia.ts`
- `apps/mobile/src/lib/localMediaPicker.ts`
- Movie Date API/test files

Server:

- `apps/server/src/routes/movie-dates.ts`
- Movie Date realtime tests

Shared:

- `packages/shared/src/movie-date.ts`

Database:

- Movie Date store tests and persistence implementation.

Relevant tests include:

- `apps/server/test/movie-dates.test.ts`
- `apps/server/test/movie-date-realtime.test.ts`
- `packages/db/test/movie-date-store.test.ts`
- `packages/db/test/postgres-movie-date-store.test.ts`
- `packages/shared/test/movie-date.test.ts`
- mobile Movie Date readiness tests
- local media tests
- Movie Date API tests

Always inspect the existing implementation before modifying it.

---

# 6. COUPLE-020 — MOVIE DATE CREATION

Purpose:

Create a production Movie Date through the existing Couple OS date/couple
architecture.

Important principle:

Movie Date creation is not an isolated feature. It belongs to the existing
authenticated couple/date model.

Preserve:

- authentication;
- couple identity;
- membership authorization;
- date persistence;
- existing date navigation;
- existing dashboard/date behavior.

---

# 7. COUPLE-021 — SHARED MOVIE DATE ROOM

Purpose:

Provide the shared authorized room/session boundary for the Movie Date.

Important architectural property:

The server is authoritative for authorization and room membership.

A user must already be:

1. authenticated;
2. a member of the correct couple;
3. authorized for the Movie Date;
4. inside the correct Movie Date room.

Future Movie Date realtime features must remain scoped to this room.

Never broadcast Movie Date state globally.

Never trust only client-side couple/session identifiers for authorization.

---

# 8. COUPLE-022 — AUTHORIZED LOCAL MEDIA

COUPLE-022 is accepted.

The implementation is deliberately local/client-side.

The selected media model is approximately:

LocalMediaSource:

- uri
- mimeType
- filename
- duration

Media selection uses the official Expo media picker.

Current implementation uses:

- `expo-image-picker`
- `expo-video`

The picker is restricted to video selection.

Local media behavior:

DEVICE A
  ↓
OS media picker
  ↓
authorized local video URI
  ↓
LocalMediaSource
  ↓
LocalMediaPlayer
  ↓
device-local playback

There is NO:

local filesystem enumeration
NO arbitrary path access
NO upload
NO media API request
NO cloud media storage
NO database media persistence
NO media transmission to USER B

This distinction is critical.

---

# 9. PRIVACY BOUNDARY FOR LOCAL MEDIA

USER A's local video is NOT shared merely because USER A selected it.

The Movie Date room synchronizes shared session state, not private local files.

Conceptually:

USER A DEVICE
  local video
       │
       ▼
  local media player
       │
       └── local only

              ROOM / REALTIME
                    │
                    ├── shared playback state
                    │
                    └── authorized session state

USER B DEVICE
       │
       └── receives shared state only

Unless a future task explicitly introduces media transfer/storage,
USER B must never receive USER A's local media URI or file.

Do not accidentally turn a local URI into a server payload.

Do not persist local filesystem paths in shared Movie Date records.

---

# 10. COUPLE-023 — PLAYBACK SYNCHRONIZATION

CURRENT TASK.

Objective:

Synchronize Movie Date playback state between authorized partners.

The goal is NOT to redesign the media player.

The goal is to make two already-authorized clients behave as one shared
playback session.

Required behavior:

- play synchronization;
- pause synchronization;
- relevant playback-position synchronization;
- authorized room synchronization;
- reconnection handling;
- temporary network interruption recovery;
- regression protection.

---

# 11. COUPLE-023 SHARED STATE MODEL

The exact implementation may be refined during analysis, but conceptually
shared playback state should contain only information necessary to describe
the shared playback session.

Example conceptual state:

PlaybackState

- status: playing | paused
- position: number
- updatedAt / revision / equivalent conflict-resolution information
- optionally source/session identity where required

Do NOT assume this exact schema must be used.

Before implementation, inspect the existing Movie Date realtime contract and
reuse it where possible.

Avoid unnecessary new infrastructure.

---

# 12. LOCAL VS SHARED STATE

This distinction is mandatory.

## Local state

Belongs to one device:

- local media URI;
- local media player instance;
- local player buffering state;
- local playback rendering;
- local picker state;
- local permission state.

## Shared state

May cross the authorized Movie Date realtime boundary:

- play/pause intent/state;
- playback position;
- synchronization revision/timestamp;
- authorized session state required for synchronization.

Never send the local media file itself as shared state.

Never send private filesystem information unnecessarily.

---

# 13. PLAYBACK SYNCHRONIZATION MODEL

The likely architecture is:

USER A DEVICE
    │
    │ playback action
    ▼
Movie Date realtime contract
    │
    ▼
authorized server/room
    │
    ├──────────────► USER B DEVICE
    │
    ▼
shared playback state

USER B's player applies the shared state to its own local media player.

The server/realtime layer synchronizes state.

Each device renders its own local media.

This means:

SHARED:
    "playing at position 125.4 seconds"

NOT SHARED:
    "/private/storage/DCIM/movie.mp4"

---

# 14. CONFLICT HANDLING

Playback is inherently stateful and both clients may attempt actions.

COUPLE-023 must avoid uncontrolled event loops.

Important:

A remote playback update must not automatically generate another outbound
playback update unless intentionally required.

Otherwise:

A plays
→ server
→ B receives
→ B emits update
→ server
→ A receives
→ A emits update
→ infinite loop

Use an explicit distinction between:

- local user intent;
- applying remote state;
- synchronization acknowledgement/state.

Potential mechanisms:

- revision;
- timestamp;
- source/client ID;
- event origin;
- server-authoritative state;
- idempotent updates.

Choose the smallest mechanism compatible with the existing architecture.

---

# 15. POSITION SYNCHRONIZATION

Position synchronization does NOT require sending player position on every
render frame.

Avoid high-frequency realtime traffic.

Use controlled synchronization events.

Potential events include:

- play;
- pause;
- seek;
- meaningful position correction;
- periodic low-frequency correction if necessary.

The implementation should balance:

accuracy
vs
network traffic
vs
battery
vs
server load
vs
player stability.

The acceptance requirement is "reasonable implementation tolerance", not
sample-perfect frame synchronization.

---

# 16. RECONNECT BEHAVIOR

Network interruption must not permanently corrupt the shared playback state.

When reconnecting:

1. re-establish authorized Movie Date realtime connection;
2. recover current authoritative shared playback state;
3. reconcile local player state;
4. avoid duplicate event storms;
5. continue normal synchronization.

Do not create a second independent Movie Date session accidentally.

Do not reset the shared state merely because the socket disconnected.

---

# 17. SECURITY REQUIREMENTS

Every synchronization operation must remain scoped to:

authenticated user
+
authorized couple
+
authorized Movie Date/session.

Never allow:

USER A → USER B from another couple
USER A → unrelated room
unauthenticated playback updates
client-controlled cross-room state injection.

Reuse existing server authorization middleware/logic.

Do not create a weaker authorization path just for playback events.

---

# 18. PERFORMANCE REQUIREMENTS

Avoid:

- position updates every animation frame;
- unnecessary database writes;
- unnecessary REST polling for realtime state;
- duplicate realtime subscriptions;
- repeated player initialization;
- full media copying;
- large media payloads;
- server-side media processing.

Prefer:

- existing realtime channel;
- compact playback events/state;
- local media playback;
- minimal synchronization messages;
- idempotent state application.

---

# 19. COUPLE-023 OUT OF SCOPE

Do NOT implement:

- Movie Date chat;
- reactions;
- complete session lifecycle;
- memories;
- cloud media upload;
- media streaming infrastructure;
- unrelated media player rewrite;
- application-wide navigation rewrite;
- design-system rewrite;
- unrelated date feature changes.

Those belong to later tasks or other roadmap phases.

---

# 20. DEVELOPMENT RULE

Before modifying anything for COUPLE-023:

1. Read `docs/ROADMAP.md`.
2. Read `tasks/COUPLE-023.md`.
3. Inspect current Movie Date mobile code.
4. Inspect current Movie Date server route.
5. Inspect current shared Movie Date contract.
6. Inspect realtime tests.
7. Inspect COUPLE-022 implementation.
8. Identify the smallest extension point.
9. Write/update the implementation plan.
10. Implement only COUPLE-023.
11. Run automated verification.
12. Perform two-device manual testing.
13. Record evidence.
14. Human acceptance is required.
15. Only after acceptance may COUPLE-024 activate.

---

# 21. VERIFICATION REQUIREMENTS

At minimum:

- typecheck;
- lint;
- unit tests;
- integration tests;
- build;
- Movie Date regression tests;
- realtime synchronization tests;
- two-client real-device test.

Manual test should cover:

USER A:
    open accepted Movie Date
    select/use local media
    press play
    pause
    seek
    continue playback

USER B:
    join same Movie Date
    observe play
    observe pause
    observe position
    perform allowed playback action
    verify USER A updates

Also test:

- temporary network interruption;
- reconnect;
- repeated play/pause;
- seeking;
- leaving/re-entering where relevant;
- authorization boundaries;
- no local media upload/sharing.

---

# 22. HUMAN ACCEPTANCE GATE

AI VERIFIED does NOT equal HUMAN ACCEPTED.

Only the Product Owner can provide final acceptance.

For COUPLE-023, human acceptance requires actual two-client testing.

Expected minimum:

- both authorized users join the same Movie Date;
- playback actions synchronize;
- position remains reasonably synchronized;
- reconnect behavior works;
- existing local-media privacy behavior remains intact;
- no unrelated functionality regresses.

If accepted:

COUPLE-023 → HUMAN_ACCEPTED

Then and only then:

COUPLE-024 may activate.

---

# 23. TASK BOUNDARY

If a discovery reveals that COUPLE-023 cannot be implemented safely without
changing architecture:

STOP.

Do not silently expand scope.

Document the architectural requirement and update the appropriate architecture
documentation before proceeding.

If a bug belongs to COUPLE-022:

Do not silently fix it as part of COUPLE-023 unless it is a necessary,
minimal compatibility correction.

If the issue belongs to COUPLE-024/025/026:

Do not implement it early.

---

# 24. IMPORTANT HISTORICAL DECISIONS

COUPLE-022:

- local media remains local;
- no upload;
- no cloud storage;
- no media persistence;
- no media transmission;
- no playback synchronization yet;
- official Expo picker;
- official Expo video playback;
- additive integration into existing readiness flow.

COUPLE-023:

- synchronization builds on COUPLE-022;
- synchronization applies shared playback state, not media files;
- local player remains responsible for actual media rendering;
- existing realtime architecture should be reused;
- no unnecessary synchronization infrastructure;
- no chat/reactions/session-lifecycle implementation yet.

---

# 25. CURRENT NEXT ACTION

The next engineering action is:

ANALYZE COUPLE-023.

Do not immediately rewrite the application.

First inspect the existing Movie Date realtime architecture and determine:

1. current realtime transport;
2. existing Movie Date events;
3. current room authorization;
4. current client subscriptions;
5. current local media player API;
6. where shared playback state can be introduced;
7. how remote updates can be applied without feedback loops;
8. how reconnect currently behaves;
9. what tests already exist;
10. smallest implementation plan.

Then implement COUPLE-023 only.

---

# 26. PERMANENT MEMORY RULE

Future agents working on Couple OS Movie Date MUST read this file before
changing Movie Date code.

If this file conflicts with `docs/ROADMAP.md`, the roadmap wins on task
sequence/scope.

If this file conflicts with actual source code, source code wins for the
current implementation state and this memory must be updated.

If this file conflicts with tests, verification evidence or current accepted
behavior, investigate before changing implementation.

Never reconstruct Movie Date architecture from conversation history alone.


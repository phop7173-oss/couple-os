# Couple OS — COUPLE-023B

## Identity

Task ID: COUPLE-023B
Title: Movie Date Media Acquisition & Distribution
Phase: Phase 5 — Movie Date
Category: Product / Media / Realtime / Native
Priority: High
Status: IMPLEMENTED (AI VERIFIED; awaiting human device acceptance)
Dependency: COUPLE-023

## Objective

Provide an authorized, integrity-verified WebRTC DataChannel media acquisition
layer so that, for one fixed Movie Date media source, a partner who does not
already hold a matching local copy can obtain it on-device and become ready —
without permanently storing movie bytes on the Couple OS server and without
altering the existing local playback / synchronization architecture.

## User Problem

A Movie Date is only watchable together when BOTH partners have the same fixed
film locally. Today a partner without the movie is told to transfer it by some
other method (AirDrop / Nearby Share / cable). 023B removes that manual step by
letting the partner download the fixed Movie Date media directly from the
creator, integrity-verified against the fixed media identity.

## Product Context

This is the smallest architecture-compatible realization of:

    ONE MOVIE DATE = ONE FIXED MEDIA SOURCE
        ↓
    YOUR COPY (creator keeps original local file; no second download)
        ↓
    PARTNER COPY (partner acquires fixed media via WebRTC DataChannel)
        ↓
    BOTH READY (creator already ready; partner ready after verified acquisition)
        ↓
    START MOVIE (existing COUPLE-023 playback synchronization)

It builds on the already-accepted COUPLE-022 (authorized local media) and
COUPLE-023 (fixed media source + playback synchronization). It adds the missing
media acquisition/distribution layer. It does not re-implement playback,
readiness gating, or session lifecycle.

## Existing Architecture (Must Reuse / Reconcile)

Read before modifying:

- `docs/ROADMAP.md` — task sequence; COUPLE-024 stays Movie Date Chat.
- `docs/ai/MOVIE_DATE_MEMORY.md` — Movie Date layered architecture + privacy boundary.
- `.project-state/CURRENT.md` — live state (COUPLE-023 = COMPLETED, COUPLE-024 = NOT_STARTED).
- `tasks/COUPLE-022.md`, `tasks/COUPLE-023.md` — accepted local-media + fixed-media behavior.
- `packages/shared/src/movie-date.ts` — `MediaSource` (fingerprint id, filename,
  mimeType, duration, size) and `MovieDateView`.
- `packages/contracts/src/events.ts` — typed Socket.IO event maps.
- `apps/server/src/realtime/index.ts` — authenticated, room-authorized Socket.IO
  server; `socket.rooms.has(roomKey)` membership check (COUPLE-023 pattern).
- `apps/server/src/realtime/rooms.ts` — `movieDateRoom(id)` room keys.
- `apps/server/src/realtime/playback.ts` — episode in-memory manager pattern.
- `apps/server/src/realtime/broadcast.ts` — `MovieDateBroadcaster`.
- `apps/server/src/routes/movie-dates.ts` + `packages/contracts/src/http.ts` — HTTP routes.
- `apps/mobile/src/lib/realtime.ts` — typed mobile Socket.IO client.
- `apps/mobile/src/components/LocalMediaSection.tsx`, `LocalMediaPlayer.tsx` —
  local selection + playback (COUPLE-022/023).
- `apps/mobile/src/lib/mediaIdentity.ts` — privacy-preserving fingerprint
  (`fingerprintMedia`, `toMediaSource`, `mediaMatchesSource`).
- `apps/mobile/app.json`, `apps/mobile/package.json` — Expo SDK 57, RN 0.86,
  `newArchEnabled: true`, plugins.
- `vitest.probe.config.ts` — node test stubs + resolver aliases (`react-native`,
  `expo-*`).

### Architecture / Native Constraints

- `react-native-webrtc` requires native code. It cannot run in Expo Go.
- A development build via `expo-dev-client` + config plugin + native prebuild is
  required on BOTH iOS and Android.
- Do NOT upgrade Expo, React Native, or unrelated dependencies. Do not break the
  existing `pnpm build:mobile` (expo export) gate.
- The server is authoritative for authentication, couple authorization, Movie
  Date room membership, fixed media metadata, WebRTC signaling, and connection
  coordination. It must NOT permanently store movie bytes and must NOT become a
  media-storage or media-streaming layer.
- Movie bytes MUST NOT travel through the Socket.IO control/event channel. Only
  WebRTC signaling (offer/answer/ICE) and transfer-control metadata (state,
  chunk ordering, progress) travel over the existing realtime infrastructure.
- Media upload from creator A: A selects an existing local file once and keeps
  using that local file; A must not download a second copy.
- Partner B acquires the fixed media into a temporary/local cache suitable for
  movie-length playback. Do NOT use RAM-only storage; use a file-backed cache
  (`expo-file-system`).
- Transfer must be chunked, ordered, bounded-memory, cancellable, resumable
  where feasible, and integrity-verified against the fixed media fingerprint.
- Existing local playback remains responsible for playback; WebRTC is media
  acquisition, NOT synchronized live video streaming.

## Scope

### In Scope

- WebRTC DataChannel media transfer between the two authorized partners of the
  same Movie Date, for the single fixed media source.
- Server-side WebRTC signaling coordination, authorized strictly to
  room-members of the Movie Date (creator offers, partner requests).
- Transfer protocol: bounded chunking, sequence ordering, explicit completion,
  cancellation, failure handling, cleanup, and integrity verification using the
  fixed media fingerprint/content hash.
- Inverse "Actually I do have it" path: partner who already holds a matching
  local copy (detected by fingerprint match) skips transfer and can become
  ready via the existing confirm flow.
- On-device receipt into a file-backed temporary/local cache (`expo-file-system`),
  incremental verification, then promotion to a verified local media used by the
  existing player.
- Readiness gating preserved: B may only become ready after a verified local
  copy exists. Player/readiness eligibility after successful verification.
- UX for partner without the movie: "Get movie" → transfer progress → verified.
  Creator UX: offer/serve the fixed media when the partner requests it.
- Native build accounting: `expo-dev-client` + config plugin +
  `react-native-webrtc`; document the prebuild path for iOS/Android. `.mf`/config
  plugin wiring in `app.json`.
- Tests (MEDIA SOURCE, TRANSFER, LOCAL STORAGE, READINESS, PLAYBACK isolation,
  PRIVACY as defined in the plan).

### Out of Scope

- Movie Date Chat (COUPLE-024) — do not implement.
- Reactions (COUPLE-025) — do not implement.
- Session lifecycle (COUPLE-026) — do not implement.
- Playback synchronization (already COUPLE-023) — do not duplicate in the
  transfer layer.
- Redesigning the existing local media selection / playback components unless a
  minimal, necessary compatibility correction is required.
- Unrelated refactors, dependency upgrades, or roadmap renumbering (COUPLE-024
  stays Movie Date Chat).
- Permanent server-side media storage of any kind.

## Acceptance Criteria

1. The two authorized partners of the same Movie Date can negotiate a WebRTC
   DataChannel whose signaling is authorized and coordinated by the server.
2. Movie bytes traverse ONLY the WebRTC DataChannel, never the Socket.IO
   control/event channel.
3. Transfer is chunked, ordered, bounded-memory, cancellable, and failure-safe
   (partial/corrupt data cleaned up).
4. The transferred media is integrity-verified against the fixed media identity
   (content fingerprint/hash) before B is eligible to become ready.
5. Partner B with no prior copy can acquire the fixed media and become ready;
   B who already holds a matching local copy skips transfer.
6. Creator A keeps using the original local file and does not download a second
   copy.
7. The fixed media exists locally on BOTH devices before Movie Date playback can
   start (existing readiness gate preserved).
8. Existing COUPLE-022/023 local media, playback synchronization, and
   COUPLE-020/021 room behavior remain green (no regressions).
9. Cross-couple / wrong-Movie-Date / unauthorized socket access to transfer and
   signaling is rejected.
10. No movie bytes are permanently stored on the server; server does not become a
    media host.
11. All six verification gates pass: `pnpm typecheck`, `pnpm lint`, `pnpm test`,
    `pnpm build`, `pnpm test:postgres`, `pnpm build:mobile`. When native
    dependency changes are present, the actual Android/iOS development-build path
    is verified separately.

## Dependencies

- COUPLE-023 (accepted fixed media + playback sync)

## Risks

- Security: transfer + signaling must be scoped to the same authorized Movie
  Date room; reject cross-couple, wrong-date, wrong transfer/fingerprint,
  unauthorized socket, and stale transfer sessions.
- Privacy: never transmit local filesystem paths or private local URIs; movie
  bytes only over encrypted WebRTC; server keeps only metadata.
- Integrity: chunk ordering, partial transfer, corrupt hash — must reject and
  clean up, never promote.
- Native: `react-native-webrtc` + `expo-dev-client` development build complexity.
  If WebRTC integration introduces major Expo/native complexity, STOP and report
  the exact blocker / smallest viable native integration / files affected /
  build impact instead of forcing a half-working implementation.
- Regression: preserve COUPLE-023 playback; do not let transfer events disturb
  play/pause/seek isolation.
- Memory: enforce bounded chunks; do not hold the entire movie in RAM.

## Implementation Requirements

Per the approved Product Owner decisions:

### Task Placement

Create `COUPLE-023B` between COUPLE-023 and COUPLE-024.

- `COUPLE-023 -> COUPLE-023B -> COUPLE-024`
- COUPLE-024 remains Movie Date Chat. Do NOT repurpose COUPLE-024.
- Do NOT change unrelated roadmap tasks.

### Transfer Mechanism

- WebRTC DataChannel between the two authorized partners.
- Server handles auth, couple authorization, fixed-media metadata, WebRTC
  signaling, and connection coordination.
- Optional TURN may relay encrypted WebRTC traffic for NAT traversal; TURN must
  only carry encrypted transient traffic and must not become permanent media
  storage.
- Server must NOT permanently store movie files / media storage / streaming layer.
- Movie bytes must NOT travel through the Socket.IO control/event channel.

### Native Build

- `react-native-webrtc` requires a development build (`expo-dev-client` +
  config plugin + iOS/Android native rebuild). Do NOT assume Expo Go works.
- Validate Android/iOS/Expo SDK 57/RN 0.86 compatibility against `app.json` and
  the existing build config BEFORE editing `package.json`.

## Verification Plan

- Typecheck
- Lint
- Unit tests
- Integration tests (signaling + transfer authorization + integrity)
- Build
- PostgreSQL tests where relevant
- `pnpm build:mobile` (expo export) — must remain green
- Real-device / manual two-client test over LAN with the native development build
- Native build verification path for iOS and Android

## Human Acceptance

### Expected

PENDING

### Actual

HUMAN ACCEPTED on 2026-12-19 together with COUPLE-023: the Product Owner
reported the two-device re-test passed and directed acceptance. Device
details were not recorded.

### Result

HUMAN ACCEPTED (2026-12-19)

## Handoff

### Agent

Implementation Engineer (OpenCode)

### Work Performed

Implemented the full COUPLE-023B media-acquisition layer:
- Shared transfer/webrtc contracts (`packages/shared/src/media-transfer.ts`) +
  typed realtime events (`packages/contracts/src/events.ts`).
- Server `MediaTransferCoordinator` + realtime wiring (auth/role/fingerprint
  authorization, signal + state relay; relays the receiver's transferId to the
  creator on request).
- Mobile pure core: streaming SHA-256, file-backed MediaCache, and
  MediaSender/MediaReceiver transfer state machine (node-unit-tested).
- Mobile native adapters: expo-file-system cache/reader + react-native-webrtc
  transport.
- In-app UX: `useMediaTransfer` hook + `MovieDateReadinessScreen.tsx` live
  Get movie / progress / Cancel / verified surface for B; A serves the fixed
  local file. Existing confirm-matching-copy path preserved.
- Native build accounting: `expo-file-system ~57.0.6`, `expo-dev-client
  ~57.0.18`, `react-native-webrtc 124.0.8`; `expo-dev-client` config plugin;
  node-resolver stubs in `vitest.probe.config.ts`.
- All six gates green. See `reports/COUPLE-023B-COMPLETION.md`.

### Files Changed

See `reports/COUPLE-023B-COMPLETION.md` (new + modified file list).

### Tests

528 node tests pass (`pnpm test`), 552 with postgres (`pnpm test:postgres`),
including 21 mobile core unit tests + 15 server transfer tests.

### Evidence

All six verification gates pass: typecheck, lint, test, build, test:postgres,
build:mobile (expo export). AI VERIFIED = YES.

### Problems

- react-native-webrtc's `RTCDataChannel` is not a public export → typed
  structurally.
- Stream `Uint8Array` generics → normalized via `new Uint8Array(...)`.
- Creator-identity race → server relays the receiver's transferId on
  `transfer:request`; creator uses that id for accept/serve/signaling.

### Decisions

- Transfer: WebRTC DataChannel; server coordinates signaling + metadata only.
- Movie bytes only over the encrypted DataChannel; never stored/streamed by
  the server.
- B who already holds a matching local copy skips transfer (existing confirm).
- Native: dev-client development build required; Expo Go unsupported for WebRTC.

### Next Step

HUMAN: real-device two-client test with the native dev build (prebuild iOS +
Android; A→B transfer → verified → ready; start together; spot checks for
reconnect/cancel/cross-couple). On acceptance, mark HUMAN ACCEPTED.

## Final Status

AI VERIFIED: YES (all gates green)
HUMAN ACCEPTED: YES (Product Owner two-device re-test passed, 2026-12-19)
# Couple OS — COUPLE-023C

## Identity

Task ID: COUPLE-023C
Title: Movie Date P0 Hardening (watch player, ICE/TURN, transfer stability,
socket validation)
Phase: Phase 5 — Movie Date
Category: Product / Media / Realtime / Native / Security
Priority: High (P0)
Status: AI VERIFIED — pending Himura two-device DIFFERENT-network acceptance
Dependency: COUPLE-023, COUPLE-023B (hardening follow-up; COUPLE-024 chat and
COUPLE-025–028 keep their numbers and are untouched by this task)

## Why

The 2026-12-19 Movie Date quality audit (base `e59238e`) found the feature
was a LAN demo of the sync idea, not yet a working long-distance Movie
Date, despite a green suite (535 passed / 24 skipped) and a passed
same-network two-device test:

1. **No player when ready/started.** The player only mounted inside the
   pre-readiness picker sections; fixing media unmounted the fixer's
   player, the partner's unmounted on match/verified, and the transferred
   source was discarded. The normal happy path had no video, no controls,
   and sync was unreachable in the watching state.
2. **No ICE servers.** `new RTCPeerConnection()` with no `iceServers`
   gathers host candidates only: typical home-NAT ↔ home-NAT and CGNAT
   pairs (the long-distance case) could never connect, with no ICE-state
   handling or timeout — the UI hung silently at requesting/0%.
3. **Transfer torn down by re-renders + sender role not established.**
   Effect dependencies on per-render objects plus `teardown()` in the
   cleanup meant ordinary re-renders — including per-chunk progress
   updates — could close the peer connection. `hasLocalMovie` was
   initial-state only, so a creator fixing media in-session could not
   serve, and after a restart could never serve again (no re-pick), while
   the UI still claimed "ready on your device" with no playable file.
4. **Unvalidated socket payloads.** Realtime handlers trusted payload
   shapes verbatim; malformed input could corrupt playback state or throw
   unhandled, ack callbacks were unguarded, and any room socket knowing a
   `transferId` could inject signals or cancel another pair's session.

## Scope (implemented)

### 1. Persistent watch player + local-source rehydration

- The readiness screen owns one retained `localSource` (picked by the
  fixer, confirmed matching copy, verified transfer, or rehydrated
  retained file). A persistent watch player bound to it stays mounted
  through readiness and the started/watching state, with play/pause/seek
  sync wired in every state.
- The transferred source is retained on verification (previously
  discarded) and backs the watch player.
- On rejoin/restart, the retained transferred file
  (`media-<mediaId>.mp4` in the document directory) is rehydrated before
  any readiness claim. When no playable file exists on this device, the
  screen says so honestly ("marked ready, but this device doesn't have
  the movie yet"), offers re-pick of a matching local copy and/or
  Get-movie, and Start is disabled from that device. Server readiness
  alone never claims a playable file.
- Regression tests: player + sync present in STARTED state from the
  retained copy; player present in both-ready state; no-file state has no
  player, no ready-on-device claim, and Start disabled.

### 2. STUN/TURN + ICE timeouts

- Pure `iceConfig.ts`: ICE servers built from `EXPO_PUBLIC_WEBRTC_*` env
  (referenced literally in `config.ts` so Expo inlines them). Public
  Google STUN is the default; TURN is used only when URLs + username +
  credential are all configured via env — credentials are never committed
  (`.env.example` documents this, including that `EXPO_PUBLIC_*` ships in
  the bundle so short-lived/scoped TURN credentials are required).
- ICE/connection state handlers feed a connection watchdog (25s): a
  connection that cannot establish fails with a clear user-facing error
  and retry instead of hanging; ICE `failed` fails fast. Connection
  state is surfaced in the transfer UI (requesting/transferring, both
  roles), and requesting can be cancelled.
- Tests: ICE config builder (default/configured/partial-TURN/malformed),
  state mapping, watchdog timeout/connected/failed/dispose, and adapter
  wiring (ICE servers reach the peer connection; timeout and ICE-failure
  surface as failed state with reason).

### 3. Transfer stability

- `useMediaTransfer` attaches socket listeners once per socket and reads
  latest inputs through refs; re-renders and progress updates cannot
  detach listeners or tear down the peer connection (teardown only on
  socket replacement/unmount). Duplicate serve/acquire relays for the
  live session are ignored.
- Sender role is derived from current local possession every render:
  fixing/confirming/receiving/re-picking in-session immediately makes
  the device able to serve; the re-pick path restores sender ability
  after a restart.
- Sender-side transfer feedback UI (connecting/sending progress/cancel/
  failure) — the sender previously saw nothing.
- P1 items fixed in the same files, with tests: serialized sender pump
  (re-entrant callbacks cannot emit duplicate seq), serialized receiver
  message handling, Expo file-reader offset bug (absolute-offset chunk
  queue; exact bytes across misaligned platform chunking),
  offer-before-receiver and early-ICE queueing/replay in arrival order.
- Tests: hook-level re-render/progress stability + in-session sender
  derivation + sender feedback; pump serialization; early offer/ICE
  queueing; reader offsets.

### 4. Socket payload validation (server)

- Every client→server realtime payload (ping, room:join,
  playback:update, transfer:request/accept/state, webrtc:signal) is
  runtime-validated with the shared zod contract schemas before touching
  state; only parsed data is used. Ack callbacks are type-guarded;
  handlers are wrapped so malformed input cannot throw unhandled or
  corrupt state; malformed room joins get a `rejected` ack.
- Schema bounds tightened: playback position, SDP (64 KiB) / ICE
  candidate (2 KiB) with offer/answer-requires-SDP and
  ICE-requires-candidate refinements, transfer metadata size/chunk caps,
  chunk base64 cap, room key must be a Movie Date id. Socket frame size
  capped at 256 KiB (signaling only; bytes never transit the server).
- Transfer participant checks: only a session's sender/receiver may
  signal or update state (no injection/cancel by other room sockets);
  receiver cannot accept its own request; sender slot cannot be stolen;
  session id cannot be hijacked by a second receiver; accept metadata
  must describe the same session/media.
- Tests: malformed/oversized/unauthorized payloads rejected over real
  Socket.IO with state intact and valid traffic still working;
  non-participant injection/cancel blocked.

### 5. Sync improvements (low-risk subset)

- Intent vs drift: deliberate play/pause are `intent`; periodic position
  reports are `drift` with `baseRevision`. The server drops stale drift
  (base predates latest intent) and status-inconsistent drift, so stale
  drift cannot override a deliberate pause/seek. Older clients sending no
  `kind` are treated as intent.
- Trailing seek emit / scrub debounce in the player: a seek inside the
  1s throttle window emits its final position when the window opens
  instead of being lost.
- Suppression no longer swallows genuine actions: only events matching
  the remote apply (expected playing transition / position) are treated
  as echoes; the opposite transition or a far seek inside the window is
  reported immediately.
- Tests: stale-drift rejection over real Socket.IO; genuine pause/seek
  inside the apply window; trailing emit; existing echo-suppression
  regressions still pass.

## Deferred (with reasons)

- **Binary DataChannel chunks + resume from offset:** protocol change
  touching sender, receiver, cache, and verification; base64 overhead
  (~33%) and restart-from-zero remain. Needs its own task with device
  throughput measurement; not trivial/safe to fold into P0 hardening.
- **TURN infrastructure provisioning:** code + env contract are ready,
  but choosing/running a TURN service (coturn vs managed, cost,
  credential issuance) is an infrastructure decision for Himura. Without
  TURN, symmetric-NAT/CGNAT pairs will now fail honestly with a clear
  error instead of hanging — they will not connect.
- **Sync protocol v2 remainder:** latency compensation
  (`updatedAt` extrapolation / clock offset), smaller seek epsilon, rate
  nudging, reconnect double-seek handling. Steady-state offset up to
  ~1s + latency remains by design until then.
- **Server production hardening beyond payload validation:** managed
  auth decision, rate limiting, ACTIVE-couple authorization / post-leave
  revocation, CORS/helmet/TLS posture, Postgres integrity, single-
  instance realtime. Ranked in the audit; separate tasks.
- **Confirm-own-copy path for a not-yet-ready partner** (instead of
  transfer): pre-existing product shape kept; re-pick exists for the
  marked-ready/no-file case.
- **Copying the fixer's picked file into app storage** for restart
  rehydration: rejected — it duplicates a movie the user already stores;
  the fixer re-picks after restart instead. Transferred copies are
  retained and rehydrated automatically.

## Acceptance gate

AI VERIFIED is not acceptance. Acceptance is Himura's two-device test on
**different networks** (see `docs/TESTING.md` → Movie Date Acceptance
Gate): transfer both directions of readiness, player on both devices in
ready + started states, play/pause/seek sync from each device,
kill/relaunch recovery, and a mobile-data (CGNAT) transfer attempt —
with TURN configured if that pair cannot connect directly.

## Evidence

- Baseline at `e59238e`: 535 tests passed / 24 skipped (Postgres suites
  skipped; cannot run in this VM, `test:postgres` false-green not
  claimed).
- New regression tests: `iceConfig.test.ts`, `mediaWebRtc.test.ts`,
  `mediaFileSystemExpo.test.ts`, `useMediaTransfer.test.tsx`, screen
  watch-player block, player sync-hardening block,
  `realtime-validation.test.ts`.
- Full gate results are recorded in the delivery report for this branch
  (typecheck, lint, full test suite, build, mobile export).

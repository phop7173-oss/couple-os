# Couple OS Testing Contract

## Normal Test Command

pnpm test

## Full Verification

./automation/verify.sh

## Test Scope

Production tests are defined by:

vitest.probe.config.ts

The configuration includes:

- packages/*/test/**/*.test.ts
- apps/server/test/**/*.test.ts
- apps/mobile/src/**/*.test.ts
- apps/mobile/src/**/*.test.tsx

The configuration excludes:

- .checkpoints/**
- **/node_modules/**
- **/dist/**

## Test Layers

### Unit

Pure business/domain logic.

### Integration

Multiple application layers working together.

### API

HTTP/API behavior and validation.

### Realtime

Socket/realtime synchronization between users.

### Regression

A permanent test for an important discovered bug.

## Rule

Do not delete or weaken a test merely because it exposes a bug.

Fix the implementation or explicitly document why the expected behavior
changed.

## Movie Date Acceptance Gate (COUPLE-023C)

Automated tests passing is NOT Movie Date acceptance. The 2026-12-19
quality audit showed a green suite coexisting with no player in the
watching state and a transfer path that could not connect across typical
home NATs, because no test layer covered devices, NAT, or latency.

Before any Movie Date change is called accepted, verify on **two physical
devices on different networks** (not the same Wi-Fi — e.g. one on home
Wi-Fi, one on mobile data or another household's network):

1. Fix the movie on device A; device B gets it via transfer (watch
   sender + receiver progress and connection state; a connection that
   cannot be established must fail with a clear error and a retry, never
   hang at requesting/0%).
2. Both partners ready: the watch player is present on BOTH devices.
3. Start together: play, pause, and seek from each device; confirm the
   other device follows and neither controls fight or echo.
4. Kill and relaunch the app on each device mid-date: the retained /
   re-picked local copy restores the player; a device without the file
   says so honestly and offers re-pick / get-movie instead of claiming
   readiness.
5. Repeat the transfer with the partner on mobile data (CGNAT). If it
   cannot connect, a TURN server must be configured
   (`EXPO_PUBLIC_WEBRTC_TURN_*`, see `apps/mobile/.env.example`) — STUN
   alone is not sufficient for symmetric-NAT/CGNAT pairs.

Record device models, networks, transfer size/time, and observed sync
offset with the acceptance result. Same-LAN success is a smoke test only.

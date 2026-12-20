# Couple OS — Next Task

## Current Milestone

Milestone 2 — Realtime Networking Core (`feature/m2-realtime-core`)

Status: implemented, automated tests green, **not merged** and human
acceptance pending. See `docs/MILESTONE-2-REALTIME-CORE.md`.

Milestone 0 (CI) and Milestone 1 (Connection Core + Supabase auth) are
merged to `main`. Himura's two-Android Milestone 1 acceptance test was
still pending when Milestone 2 started (2026-12-20) — do not claim human
acceptance for either milestone.

## Next

1. Himura: M1 two-Android different-network acceptance, then M2
   acceptance steps in `docs/MILESTONE-2-REALTIME-CORE.md`.
2. Merge `feature/m2-realtime-core` only on Himura's approval.
3. Milestone 3 — P2P Connection Management (peer manager, TURN
   provisioning; Cloudflare TURN is the approved default), gated on
   Himura's go-ahead. E2EE decision is required before Milestone 4.

## Required Gate

Typecheck, lint, test, build, mobile export; live PostgreSQL tests in CI.
Two devices on different networks for every realtime milestone;
third-user unauthorized test for every sharing milestone.

## Rule

Do not invent requirements for a milestone Himura has not approved.

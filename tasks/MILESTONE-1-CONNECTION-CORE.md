# Milestone 1 — Couple Connection Core

State: AI VERIFIED (automated gates), human acceptance pending.
Branch: `feature/m1-connection-core` (draft PR to `main`, do not merge
without Himura). Base: `main` `cfba1bf`.

Objective: managed-auth-ready identity, invite pairing lifecycle with
disconnect revocation, devices (max 3, revocable), profile, SecureStore
session, local SQLite foundation, NativeWind removal. Android-first.

Full design, spike verdict, contracts, and Himura's next steps:
`docs/MILESTONE-1-CONNECTION-CORE.md`.

Acceptance gates:
- [x] Pairing E2E (service + HTTP tests)
- [x] Third-user rejection
- [x] Invite expiry / reuse / tamper / self-accept rejection
- [x] Disconnect revocation (HTTP + shared-resource access)
- [x] Device limit / refresh / revoke
- [x] Restart persistence (SecureStore session, SQLite migrations)
- [x] Auth fail-closed in production config
- [x] Existing suite green (typecheck/lint/build/mobile export)
- [ ] Provider account/keys + SDK sign-in adapter (Himura decision)
- [ ] Two-Android different-network pairing + Movie Date test (Himura)
- [ ] Postgres live tests in CI (after PR #6 workflow lands)

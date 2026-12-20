# Milestone 1 — Couple Connection Core

Status: implemented on `feature/m1-connection-core`, draft PR to `main`,
**not merged**. Real provider sign-in is **not** live yet: Himura has not
created a Clerk/Supabase account, so the provider SDK adapter is the one
remaining integration step (see "What Himura must do"). Everything else —
pairing, devices, profile, disconnect revocation, session persistence,
local SQLite foundation — works today in dev mode and against any
configured OIDC/JWKS provider for API/socket authorization.

Approved defaults (2026-12-20): managed OIDC, Clerk-first evaluated
against Supabase Auth, behind an OIDC/JWKS abstraction; max 3 devices per
account, listed and revocable; NativeWind removed; Android-first (both
test phones Android); Cloudflare TURN later (M3); E2EE before M4 with
per-device public keys designed in, no custom crypto.

## Auth provider spike verdict

**Proceed Clerk-first, conditional on Himura accepting: US-only
identity-data hosting, a production domain, and either 7-day sessions on
the free Hobby tier or ~$20–25/mo Pro for custom session length / MFA /
passkeys / branding removal.** If any condition is unacceptable, flip to
Supabase Auth — the abstraction makes that a config + SDK-adapter change,
not a rewrite.

Evidence (official docs/pricing, accessed 2026-12-20):

| Dimension | Clerk | Supabase Auth |
|---|---|---|
| Expo SDK | First-party `@clerk/expo` (peer range includes Expo SDK 57), SecureStore token cache, prebuilt/native auth UI (beta), dev build required | No Expo SDK; `@supabase/supabase-js` + hand-built UI, DIY encrypted session storage, PKCE/deep-link handling |
| JWT/JWKS | RS256 session JWT, JWKS at Frontend API `/.well-known/jwks.json`, `iss` pinned, no default `aud`, `azp` checked when present | Asymmetric signing by default, JWKS + issuer, `aud="authenticated"` (generic) |
| Session | JWT ~60s, SDK auto-refresh; Hobby session fixed 7 days, Pro custom | Access token 1h, rotating refresh, effectively indefinite sessions |
| Free tier | $0, 50k monthly retained users, no MFA/passkeys, branding, dev instance 100 users, prod needs own domain | $0, 50k MAU, free TOTP MFA, but projects pause after 1 week idle and real email needs custom SMTP |
| Paid | Pro $25/mo ($20 annual), then $0.02/MRU | Pro from $25/mo, 100k MAU included, then $0.00325/MAU (~6x cheaper at scale) |
| Region | US-hosted identity data, no region choice | Choose region incl. Singapore `ap-southeast-1` |
| Exit | Closed source; CSV export incl. password digests/TOTP, no passkeys/social/sessions | Postgres `auth.users`, open-source/self-hostable, lowest lock-in |
| Deletion | Built-in self-delete + `user.deleted` webhook | Build server endpoint with secret key |

Design rules either way:

- **Never map a couple to a Clerk Organization or Supabase RLS tenancy.**
  Couple membership is Couple OS data (`couples` table), keyed by the
  provider subject with `auth_provider`/`auth_subject` stored alongside.
- Lazy-provision the `users` row on first authenticated request, so a
  missed webhook never blocks a couple.
- Socket.IO fetches a fresh token on every connect/reconnect; never cache
  a JWT (Clerk tokens live ~60s).

Sources: clerk.com/pricing, clerk.com/docs/expo/getting-started/quickstart,
docs.expo.dev/guides/using-clerk, clerk.com/docs/guides/sessions/manual-jwt-verification,
supabase.com/pricing, supabase.com/blog/jwt-signing-keys,
supabase.com/docs/guides/platform/manage-your-usage/monthly-active-users.

Unverified: Myanmar card-payment acceptance, SMS to +95 (avoid SMS login
initially), Clerk Hobby production email limits, Supabase free-pause
behaviour under auth-only traffic. Re-check pricing before paying.

## What was built

### Server (`apps/server`)
- Auth config fail-closed: `NODE_ENV=production` + `DEV_AUTH_ENABLED`
  throws at startup; production token mode requires `AUTH_ISSUER` and an
  https `AUTH_JWKS_URL`. Optional `AUTH_AUTHORIZED_PARTY` (`azp`) check.
- New routes: `GET /me`, `PATCH /me/profile`, `POST|GET /me/devices`,
  `DELETE /me/devices/:id`, `POST /couple/invites`,
  `POST /couple/invites/accept`, `POST /couple/disconnect`
  (`/couple/leave` kept as alias).
- Invites: 80-bit Crockford code, SHA-256 hash at rest, 72h expiry,
  single-use, one live invite per inviter (new code revokes old),
  accept rate-limited (10/hour/user), self-accept and already-paired
  (third-user) rejection.
- Shared resources require an **ACTIVE** couple: Movie Date
  create/list/get/readiness/media/start, shared dates, and realtime room
  joins all re-check membership. PENDING couples and disconnected
  ex-partners get no access through stale partner fields.
- Disconnect marks the couple DISCONNECTED, revokes pending invites, and
  evicts both partners' live sockets.

### Database (`packages/db`, migration `0006_m1_connection_core`)
- New `users`, `devices`, `invites` tables; `couples.status/paired_at/
  disconnected_at`; `movie_dates.couple_id`; foreign keys and indexes
  throughout; backfill for legacy rows (user stubs, status derivation,
  Movie Date couple linking, orphan date cleanup).
- `ConnectionStore` (Postgres transactional accept with row lock;
  in-memory with serialized accept) and couple-store disconnect
  semantics: `getForUser` only returns PENDING/ACTIVE.

### Mobile (`apps/mobile`, Android-first)
- NativeWind, gluestack, and tailwind removed (were unwired).
- `expo-secure-store` session persistence + installation id; identity
  restores across restarts; stored dev identity is dropped in provider
  builds. Bearer token attached to API + socket when present; dev header
  only on explicit opt-in and never with a provider configured.
- Sign-in screen with provider/dev/unconfigured modes (honest states, no
  fake login). Pairing UI: create invite code/link (link = QR payload,
  copy button), accept partner code/link, disconnect. Settings: profile
  name/timezone, device list + revoke, sign-out.
- Device registration on sign-in/restore (same installation refreshes
  the same row).
- `expo-sqlite` local foundation: versioned migrations, outbox/inbox,
  couple/profile caches. No secrets in SQLite.

### Contracts (`packages/shared`, `packages/contracts`)
- Profile/device/invite schemas, `MAX_DEVICES_PER_ACCOUNT = 3`,
  `INVITE_TTL_HOURS = 72`, invite code normalization/link helpers,
  couple status `DISCONNECTED`, shared HTTP route table entries.

## What Himura must do next

1. **Provider account (decision point):** confirm Clerk conditions above
   (US hosting, production domain, 7-day free sessions vs Pro) or choose
   Supabase (Singapore region, custom SMTP, $25/mo to avoid pausing).
   Then create the account/app and provide, via secure env entry only
   (never chat):
   - App: `EXPO_PUBLIC_AUTH_PROVIDER`, `EXPO_PUBLIC_AUTH_PUBLISHABLE_KEY`
     (publishable key is public by design).
   - Server: `AUTH_PROVIDER`, `AUTH_JWKS_URL`, `AUTH_ISSUER`
     (+ `AUTH_AUTHORIZED_PARTY` for Clerk if used). Secret/webhook keys
     stay in server env/dashboard only.
   After that, the provider SDK adapter (`@clerk/expo` sign-in flow
   calling `signInWithSession`) is a small follow-up PR.
2. **CI file:** add `.github/workflows/ci.yml` via GitHub UI on PR #6
   (the Muse GitHub App cannot write workflow files).
3. **Two-Android different-network test:** see acceptance script in the
   PR description. Also still open from M0: Movie Date different-network
   test (TURN decision if CGNAT blocks transfer).

## Deferred / risks

- Provider SDK sign-in UI (blocked on account/keys + Clerk-vs-Supabase
  confirmation above). QR *rendering* (payload/link + copy shipped;
  camera scan + QR image need a QR library decision).
- Per-device E2EE keys: `devices.public_key` column + registration field
  exist; key generation/verification is M4 (libsignal evaluation).
- Device revoke does not yet kill that device's live socket (socket is
  not device-bound until M2 realtime core); disconnect does evict.
- Account deletion cascade, webhooks, push registration: M2+.
- Postgres live tests run in CI once PR #6 lands; locally they are
  skipped in this VM and not claimed.

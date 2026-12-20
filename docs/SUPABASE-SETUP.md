# Supabase Auth — Setup Guide

Decision (2026-12-20): Couple OS uses **Supabase Auth** (chosen over
Clerk). The Supabase organization **"couple os"** already exists and is
connected to Himura's GitHub account. This guide is the exact remaining
setup. The code is env-driven: no project ref or key is hardcoded, and
nothing works (honestly, fail-closed) until the values below are set.

## What is safe to share, and what is not

| Value | Where it goes | Safe in chat/git? |
|---|---|---|
| Project URL `https://<project-ref>.supabase.co` | mobile + server env | Yes — public |
| Anon / publishable key | mobile env | Yes — public client config, ships in the app bundle |
| Service-role / secret key | server env only, if ever needed | **Never** in chat, git, or the app |
| Database password | password manager only | **Never** in chat or git |

The current integration does **not** need the service-role key at all:
the server verifies user access tokens against Supabase's public JWKS.
Do not copy it anywhere unless a future task explicitly requires it.

## 1. Create the project (Himura, in the Supabase dashboard)

1. Open the **"couple os"** organization → **New project**.
2. Name: `couple-os` (or your choice).
3. Region: **Southeast Asia (Singapore)** — `ap-southeast-1`, closest to
   Myanmar.
4. Database password: generate a strong one and store it in your
   password manager. Never send it in chat.
5. Wait for provisioning to finish.

## 2. Auth settings (dashboard → Authentication)

1. **Providers → Email**: enabled (default). Email/password is the
   sign-in method the app implements.
2. **Confirm email**: decide deliberately.
   - ON (recommended for production): new users must click a confirmation
     link before signing in. The app handles this state honestly
     ("Check your email to confirm…").
   - OFF (faster two-phone testing): sign-up signs in immediately.
     Acceptable while testing with your own two accounts; turn it back
     ON before real users.
3. **URL configuration → Redirect URLs**: email/password sign-in does
   not need redirects. If confirmation emails should return to the app,
   add the Expo deep-link scheme used by the build (check `app.json`
   `scheme`) as `coupleos://**` — adjust to the actual scheme. For Expo
   Go development, `exp://**` can be added temporarily and removed for
   production.
4. **SMTP**: the built-in email service is rate-limited and meant for
   testing. Before real users, configure custom SMTP
   (Authentication → Emails → SMTP settings) with your own provider so
   confirmation/reset emails actually deliver.

## 3. Collect the public values (dashboard → Project Settings → API)

- **Project URL** — `https://<project-ref>.supabase.co`
- **anon / publishable key** — the public client key

These two are the only values Muse needs from you, and both are safe
to paste in chat.

## 4. Configure the mobile app

In `apps/mobile/.env` (gitignored; see `apps/mobile/.env.example`):

```bash
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon/publishable key>
```

Remove/leave unset `EXPO_PUBLIC_DEV_AUTH_ENABLED` for provider builds —
dev identities are ignored whenever Supabase is configured. Rebuild the
app after changing env (Expo inlines `EXPO_PUBLIC_*` at build time).

## 5. Configure the server

In `apps/server/.env` (gitignored; see `apps/server/.env.example`):

```bash
SUPABASE_URL=https://<project-ref>.supabase.co
# Remove DEV_AUTH_ENABLED (or set false) — it is ignored once a provider
# is configured, and production refuses to start with it enabled.
```

From `SUPABASE_URL` the server derives:

- issuer `https://<project-ref>.supabase.co/auth/v1`
- JWKS `https://<project-ref>.supabase.co/auth/v1/.well-known/jwks.json`
- audience `authenticated`, and requires the `role: authenticated`
  claim, so the anon key and service-role key can never authenticate
  as a user.

Explicit `AUTH_JWKS_URL` / `AUTH_ISSUER` / `AUTH_AUDIENCE` still win if
set (generic OIDC seam). No service-role key is read.

## 6. Verify (two Android phones, different networks)

1. Start the server with the env above; start the mobile build with the
   mobile env above.
2. Phone A: create an account, sign in. Phone B: create the partner
   account, sign in.
3. Pair with an invite code, confirm the couple becomes ACTIVE, check
   device list (max 3), disconnect/re-pair, and Movie Date chat.
4. Restart both apps: sessions must restore without signing in again.
5. Sign out on one phone: protected areas must return to sign-in.

Until this passes with the real project, live sign-in is **unverified** —
the automated tests use a local test JWKS and a mocked client.

## Later: Supabase Postgres

The same project can later host the app database: set the server's
`DATABASE_URL` to the project's Postgres connection string (pooler URL
from Project Settings → Database). That migration is deliberately **not**
part of the auth integration; it needs its own task (migrations, RLS
posture, backup/pause behavior on the free tier).

# Milestone 2 — Realtime Networking Core

Status: implemented on `feature/m2-realtime-core` (from `main` 70ca828:
Milestone 0 CI + Milestone 1 Connection Core + Supabase auth merged),
**not merged, not pushed** at time of writing. Himura approved starting
Milestone 2 on 2026-12-20 while his two-Android Milestone 1 acceptance
test was still pending (laptop charging) — **neither M1 nor M2 human
acceptance is claimed**. Automated tests cover the protocol below; the
two-device different-network gate remains Himura's.

Scope (roadmap row 2): authenticated Socket.IO couple rooms, partner-only
presence with multi-device accuracy, persisted couple event log with
per-couple `seq` + reconnect replay, per-socket rate limiting, device
binding/revocation for live sockets, and push registration/dispatch.
Existing Movie Date events are untouched. No Redis, no new dependencies,
no mocks presented as production.

## Protocol (contracts events v1)

All shapes live in `packages/contracts/src/events.ts`; identity and couple
membership are always server-derived — clients never supply a couple id.

- Handshake: existing auth (`auth.token` or dev `auth.devUser`) plus
  optional `auth.deviceId`. When present it must name an **active device
  of the authenticated user**, otherwise the connection is rejected with
  `device revoked`. The socket is bound to that device
  (`socket.data.deviceId`).
- `couple:join { lastSeq? }` → ack `joined { coupleId, presence,
  latestSeq, replay, gap }` or `rejected { reason }`
  (`no_active_couple` / `rate_limited` / `invalid_request` /
  `server_error`). The server resolves the caller's ACTIVE couple, joins
  the socket to `couple:<id>`, replays events after `lastSeq` (bounded,
  default 200), and broadcasts `presence:update` to the room. `gap: true`
  means replay is not the complete continuation of `lastSeq` (truncated
  batch — re-join with the advanced cursor for the next page; pruned log;
  or cursor ahead of the server — resync shared state via HTTP).
- `couple:event { type, payload, clientEventId }` → ack
  `sent { event }` / `rejected { reason }` (`unauthorized` /
  `invalid_event` / `rate_limited` / `server_error`). Only from a socket
  joined to the couple room, with ACTIVE membership re-verified on every
  append. `type` must match `^[a-z][a-z0-9_.-]{0,63}$`; `payload` must be
  a JSON object ≤ 8 KB serialized. The event is persisted, broadcast to
  the couple room **including the sender** as `couple:event`, and acked
  with the envelope `{ v: 1, coupleId, seq, type, actorUserId, payload,
  clientEventId, createdAt }`. Resending the same `clientEventId` returns
  the original envelope with the same `seq` and does **not** re-broadcast.
- `presence:update { v: 1, coupleId, partners: [partner, partner] }` —
  partner-only, sent to the couple room on join/disconnect. Each partner:
  `online` (≥1 live socket), `deviceCount` (distinct bound devices;
  unbound sockets count singly), `lastSeenAt` (in-memory last disconnect,
  `null` if never seen this server run). A third user (no couple, or a
  different couple) is rejected at `couple:join` and receives nothing.
- Movie Date room presence multi-socket bug fixed: a user stays present
  until their **last** socket in the room leaves.

## Persistence (migration 0007)

- `couple_events (id, couple_id FK, seq, type, actor_user_id FK, payload
  jsonb, client_event_id, created_at)` with `unique(couple_id, seq)`,
  `unique(couple_id, actor_user_id, client_event_id)` and a
  `(couple_id, seq)` index. Seq assignment is atomic per couple:
  transaction + `pg_advisory_xact_lock(hashtext(couple_id))` (in-memory
  store serializes appends equivalently). Generated with drizzle-kit
  (`0007_m2_realtime_core.sql` + snapshot + journal).
- `push_registrations (id, user_id FK, device_id FK nullable, token
  unique, platform, created_at, updated_at, revoked_at)`.
- Store: `packages/db/src/realtime/` (`appendEvent`, `listEventsAfter`,
  `seqBounds`, `registerPushToken` upsert-by-token, `listActivePushTokens`,
  `revokePushTokensForDevice`, `revokePushToken`), factory like the other
  stores. `ConnectionStore.getActiveDevice(userId, deviceId)` added to
  both implementations.

## Rate limiting

Per-socket fixed windows (`apps/server/src/realtime/rate-limit.ts`,
injectable via `RealtimeOptions.rateLimits` / `BuildAppOptions.rateLimits`):
ping 60/min, room:join 30, couple:join 30, couple:event 60, chat:message
60, playback:update 600 (drift reports), webrtc:signal 600 (ICE bursts),
transfer:request/accept 30, transfer:state 600. Over-limit events are
dropped with a `rate_limited` ack rejection where the event has an ack;
sustained abuse (>3× the limit in one window) disconnects the socket.
Malformed-payload rejection is unchanged.

## Device revocation (deferred M1 item, folded in)

`DELETE /me/devices/:id` now also disconnects live sockets bound to that
device (only that device — the user's other devices stay connected) and
revokes its push tokens. A revoked device also fails the handshake.
Disconnect-pairing socket eviction (M1) is unchanged.

## Push

- API: `POST /me/push-token { token, platform, deviceId? }` (device must
  be the caller's own active device), `DELETE /me/push-token { token }`.
- Dispatcher: `apps/server/src/push/` — Expo push service
  (`https://exp.host/--/api/v2/push/send`) **only when
  `EXPO_PUSH_ENABLED=true`** (optional `EXPO_ACCESS_TOKEN`). While
  disabled it returns `{ status: "disabled", attempted: 0 }` and never
  fakes a send. `DeviceNotRegistered` tickets revoke the token.
- Trigger: a newly appended couple event while the partner has no live
  socket dispatches a generic wake push — title `Couple OS`, body
  `New activity from your partner`, data `{ type: "couple.event",
  coupleId, seq }`. Event payload content never transits the push
  provider. Fire-and-forget with error logging; injectable for tests.
- Mobile: `expo-notifications` is **not** yet a dependency, so
  `apps/mobile/src/lib/push.ts` is an honest seam:
  `getExpoPushToken()` reports `not_configured`,
  `registerPushTokenWithServer(token, platform, deviceId)` is wired to
  the API for when a real token exists.

### Enabling push for real (Himura / build step)

1. `npx expo install expo-notifications` and add its config plugin.
2. Create/link the EAS project; put the EAS project id in app config.
3. Android: FCM credentials via `eas credentials` (google-services.json /
   FCM V1 service account). iOS (when in scope): APNs key via
   `eas credentials`. Push does not work in Expo Go on Android SDK 53+ —
   use a development/EAS build.
4. Request notification permission, read
   `Notifications.getExpoPushTokenAsync({ projectId })`, call
   `registerPushTokenWithServer(...)`.
5. Set `EXPO_PUSH_ENABLED=true` (and optionally `EXPO_ACCESS_TOKEN`) on
   the server.

## Mobile

- `connectMovieDateSocket(devUser, { deviceId? })` binds the handshake to
  the registered device id (persisted in SecureStore when device
  registration returns, cleared on sign-out; registry restored at launch).
  `connectCoupleSocket` is the same typed socket for couple events.
- `CoupleRealtimeClient` (`apps/mobile/src/lib/coupleRealtime.ts`):
  join-with-replay on every connect, `lastSeq` persisted in the local
  SQLite kv table (localDb migration v2), replay paging, gap surfacing
  via `onGap`, seq dedupe, presence forwarding, `sendEvent` with
  idempotent client ids. Lib layer + tests only — no screen redesign and
  no presence indicator UI in this milestone (deliberate; screens consume
  `onPresence`/`onEvent` when Himura wants the UI).

## Tests

- Contracts: envelope/type/payload bounds, join/replay/gap, presence
  shape, push routes (`packages/contracts/test/couple-events.test.ts`).
- DB in-memory store: seq atomicity under concurrency, idempotency,
  replay bounds, push lifecycle, `getActiveDevice`
  (`packages/db/test/realtime-store.test.ts`).
- DB live Postgres: appended to
  `packages/db/test/postgres-couple-store.test.ts` (already listed in the
  CI postgres job, which cannot be edited from the GitHub App) —
  concurrent append seq, dedupe, bounds, push upsert/revoke,
  `getActiveDevice`. **No CI workflow change needed.**
- Server: `apps/server/test/realtime-m2.test.ts` (join/presence,
  broadcast, idempotency, malformed, third-user isolation, replay
  paging + gap, multi-device presence, push routes + offline wake +
  invalid-token revocation, device-revoke eviction + handshake
  rejection, rate limit + abuse disconnect, chat rate limit),
  `apps/server/test/push.test.ts` (dispatcher honesty),
  presence multi-socket cases in `apps/server/test/presence.test.ts`.
- Mobile: `coupleRealtime.test.ts` (cursor, paging, gap, dedupe, kv
  persistence), `push.test.ts` (not-configured honesty, API wiring).

## Acceptance (Himura, two Androids, different networks)

Prerequisite: finish the pending M1 acceptance first (pairing, third-code
rejection, disconnect, re-pair, device revoke, relaunch persistence).

1. Both phones signed in and paired; server reachable from both networks
   (not same Wi-Fi). Open the app on both: each should show the partner
   online once presence UI lands; until then verify via server logs /
   a `couple:join` from a test client.
2. Kill the app on phone B; trigger a couple event from A (test client or
   future UI); reopen B: it replays exactly the missed events in order.
3. Revoke phone A's device from the device list (or API) while A is
   connected: A's socket drops, B stays connected; A cannot reconnect
   until it re-registers (sign-in refresh re-registers the installation).
4. Push wake: only after the enabling steps above; with B's app killed,
   an event from A produces the generic notification on B.

## Unverified / honest limits

- M1 two-Android acceptance still pending; M2 human acceptance not done.
- Push delivery unverified end-to-end (no expo-notifications, no
  EAS/FCM/APNs credentials, dispatcher disabled by default).
- Presence `lastSeenAt` is in-memory per server process; no Redis /
  multi-instance presence (roadmap: only if a second instance appears).
- Event log has no retention/pruning policy yet; `gap` handles a future
  pruned log, but nothing prunes today.
- Live-Postgres tests run in CI's postgres job; local run depends on
  `TEST_DATABASE_URL` / `pnpm test:postgres` availability.

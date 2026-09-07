# Couple OS — COUPLE-025

## Identity

Task ID: COUPLE-025
Title: Movie Date Reactions
Phase: Phase 5 — Movie Date
Category: Product / Realtime / Reactions
Priority: High
Status: PLANNED
Dependency: COUPLE-024

## Objective

Add lightweight, ephemeral emoji reactions inside the authorized Movie Date room so partners can express real-time emotional responses without interrupting playback or chat.

## User Problem

During a shared Movie Date, couples want to react to moments — a laugh, a surprise, a tear — without typing a full message or disrupting the viewing experience. Reactions are quick, visual, and transient.

## Product Context

Reactions are scoped to a live Movie Date session. They are ephemeral visual bursts that appear briefly and then fade. There is no reaction history, no reaction persistence, and no reaction aggregation. This is NOT a social media reaction system; it is a couple's real-time emotional expression during a shared experience.

## Existing Architecture

### Must Reuse

- Existing Socket.IO realtime infrastructure (`apps/server/src/realtime/index.ts`)
- Existing `ClientToServerEvents` / `ServerToClientEvents` typed event maps (`packages/contracts/src/events.ts`)
- Existing room authorization: `socket.rooms.has(roomKey)` (same path as `playback:update` and `chat:message`)
- Existing `movieDateRoom(movieDateId)` room key (`apps/server/src/realtime/rooms.ts`)
- Existing shared schema conventions (`packages/shared/src/movie-date.ts`)
- Existing mobile socket connection (`apps/mobile/src/lib/realtime.ts`)
- Existing `MovieDateReadinessScreen` (where reaction UI will be integrated)
- Existing `useIdentity` hook for client-side user identity
- COUPLE-024 chat infrastructure (event maps, authorization pattern)

### Architecture Constraints

- Reactions flow through the SAME Socket.IO server instance
- Room authorization uses the SAME `socket.rooms.has(roomKey)` check
- No separate websocket, no WebRTC, no Redis, no message broker
- No persistent reaction storage
- Reactions MUST NOT modify playback semantics
- Reactions MUST NOT transmit movie media

## Scope

### In Scope

- Allowed reaction set (curated emoji/unicode set, e.g., heart, laugh, cry, clap, fire, popcorn)
- Client → server reaction event
- Server → client reaction broadcast
- Room-scoped reaction routing
- Server-side authorization check (socket must be room member)
- Sender identity resolution (server-derived)
- Reaction display/animation (brief visual burst, auto-dismiss)
- Duplicate handling (idempotent display, no aggregation)
- Realtime broadcast behavior
- Mobile UI (reaction bar, tap to send, animation)
- Cleanup/lifecycle (reactions disappear after display duration)
- Regression tests

### Out of Scope

- Persistent reaction storage or history
- Reaction aggregation or counts
- Custom emoji or user-defined reactions
- Reaction notifications
- Reactions outside of Movie Date room
- Generic social reaction system
- Reaction editing or removal
- Push notifications for reactions

## Dependencies

- COUPLE-024 (Movie Date Chat) — must be HUMAN ACCEPTED before implementation begins

**Implementation is currently BLOCKED**: COUPLE-024 is not yet implemented. This task file exists as PLANNED documentation. Implementation must not begin until COUPLE-024 becomes HUMAN_ACCEPTED.

## Acceptance Criteria

1. An authorized partner can send a reaction from the allowed set.
2. The partner sees the reaction appear briefly on both devices.
3. Sender identity is indicated (who sent the reaction).
4. Unauthorized users cannot send reactions to the room.
5. Reactions are scoped to the Movie Date room and do not leak.
6. Reactions do not interfere with playback synchronization.
7. Reactions do not interfere with chat messages.
8. Reactions auto-dismiss after a brief display duration.
9. No movie file, URI, path, or media metadata is transmitted via reactions.
10. Regression tests pass; existing chat/playback/room/media behavior is preserved.

## Technical Context

### Realtime Events

Add to `ClientToServerEvents`:
```
"reaction:send": (payload: ReactionSendPayload) => void
```

Add to `ServerToClientEvents`:
```
"reaction:broadcast": (payload: ReactionBroadcastPayload) => void
```

### Shared Schemas

Add to `packages/shared/src/`:
- `reactionTypeSchema` — enum of allowed reaction types
- `ReactionType` type export
- `reactionBroadcastSchema` — `{ id, senderId, reactionType, createdAt }`

### Reaction Set

Define a fixed, curated set of allowed reactions:
```typescript
const REACTION_TYPES = ["heart", "laugh", "cry", "clap", "fire", "popcorn"] as const;
```

The server validates that the submitted reaction type is in the allowed set. Unknown types are rejected.

### Server Handler

In `apps/server/src/realtime/index.ts`, add a `reaction:send` handler:
1. Verify `socket.data.user?.id` exists
2. Verify `socket.rooms.has(movieDateRoom(movieDateId))`
3. Validate payload (reaction type in allowed set)
4. Server-generate: `id` (UUID), `createdAt` (nowIso), `senderId` (from socket identity)
5. Broadcast `reaction:broadcast` to the room via `io.to(roomKey).emit(...)`

### Mobile UI

Add a reaction bar to the Movie Date experience (below or above the media player):
- Row of reaction buttons (emoji icons for each allowed type)
- Tap to send: emits `reaction:send` immediately
- On receiving `reaction:broadcast`: show an animated overlay briefly (e.g., floating emoji that rises and fades over 2-3 seconds)
- Multiple reactions can overlap (no queue, just visual layering)
- Sender identity shown briefly with the reaction

### Reaction Lifecycle

```
User A taps reaction (e.g., heart)
  → client emits "reaction:send" with { movieDateId, reactionType: "heart" }
  → server validates room membership + reaction type
  → server generates { id, senderId, reactionType, createdAt }
  → server broadcasts to room
  → both clients show animated reaction overlay
  → reaction auto-dismisses after display duration
  → reaction is gone (no persistence)
```

## Data / State Model

### Client State (per device, in-memory only)

```
activeReactions: Array<{ id, senderId, reactionType, createdAt, expiresAt }>
```

### Server State

None. The server is a pass-through for reaction routing. No persistence, no aggregation, no history.

### Persistent State

None. Reactions are ephemeral.

### Realtime Events

| Event | Direction | Payload |
|---|---|---|
| `reaction:send` | Client → Server | `{ movieDateId, reactionType }` |
| `reaction:broadcast` | Server → Client | `{ id, senderId, reactionType, createdAt }` |

## Security / Authorization

- Server validates socket identity on every reaction
- Server validates room membership on every reaction
- Server validates reaction type is in the allowed set
- Cross-couple reactions are rejected
- Sender identity is server-derived, not client-claimed in broadcast

## Privacy

- Reactions are text/emoji only; no file/media/URI sharing
- Reactions are scoped to the authorized Movie Date room
- No persistence means no server-side reaction data to protect
- Cross-couple isolation enforced by room membership check

## Failure / Reconnect Behavior

- If socket disconnects, active reaction animations continue to play out locally
- On reconnect, no reaction history is replayed (ephemeral by design)
- If server rejects a reaction (unauthorized, invalid type), client shows a brief error or silently drops
- Socket.IO auto-reconnect is reused

## Performance

- Reactions are tiny payloads (< 200 bytes each)
- User-initiated only (no high-frequency events)
- Animation uses React Native Animated or similar lightweight approach
- No performance concern for typical usage (a few reactions per minute)

## Implementation Requirements

- Preserve existing architecture (Socket.IO, room authorization, event maps)
- Reuse existing realtime infrastructure
- No persistent reaction storage
- No message broker, no Redis, no WebRTC
- No fake persistence
- No unrelated rewrites
- No silent scope expansion
- Do not transmit media files or local URIs via reactions
- Do not modify playback synchronization behavior
- Do not upgrade dependencies unnecessarily

## Verification Plan

- `pnpm typecheck`
- `pnpm lint`
- `pnpm test` (unit + integration)
- `pnpm build`
- Mobile: two-client real-device reaction test

### Regression Verification

- Existing COUPLE-020/021/022/023/024 tests remain green
- Existing playback synchronization tests pass
- Existing chat tests pass
- Existing room authorization tests pass
- Existing local media tests pass

### New Test Coverage

- Reaction type schema validation (valid types accepted, unknown rejected)
- Server handler: valid reaction broadcast, unauthorized rejection, non-member rejection
- Server handler: sender identity derived from socket
- Mobile: reaction bar rendering, tap-to-send behavior
- Mobile: reaction animation display and auto-dismiss
- Integration: two authorized clients exchange reactions
- Integration: reactions do not affect playback state
- Regression: existing tests unchanged

## Human Acceptance

### Expected

Product Owner performs a two-device real-device test:
1. USER A and USER B join the same authorized Movie Date with playback active.
2. USER A taps a reaction (e.g., heart).
3. USER B sees the reaction animation appear briefly.
4. USER B taps a different reaction.
5. USER A sees USER B's reaction.
6. Confirm reactions appear with sender identity.
7. Confirm reactions auto-dismiss after a few seconds.
8. Confirm reactions do not pause or affect playback.
9. Confirm reactions do not appear in chat.
10. Confirm existing Movie Date features are unaffected.

### Actual

PENDING

### Result

PENDING

## Existing Capability Reused

- Socket.IO server and client
- Typed event maps (`packages/contracts/src/events.ts`)
- Room authorization via `socket.rooms.has(roomKey)`
- `movieDateRoom()` room key
- Shared schema conventions
- `useIdentity` hook
- `MovieDateReadinessScreen` for UI integration
- COUPLE-024 chat event map patterns

## Deliberately Not Reimplemented

- Authentication (COUPLE-010/011)
- Couple authorization (COUPLE-014/015)
- Movie Date creation (COUPLE-020)
- Movie Date room / Socket.IO infrastructure (COUPLE-021)
- Local media selection/playback (COUPLE-022)
- Playback synchronization (COUPLE-023)
- Chat messaging (COUPLE-024)
- Room presence tracking (COUPLE-021)
- Database persistence
- Navigation structure
- Design system

## Handoff

### Agent

TBD (implementation agent after COUPLE-024 acceptance)

### Work Performed

TBD

### Files Changed

TBD

### Tests

TBD

### Evidence

TBD

### Problems

TBD

### Decisions

TBD

### Next Step

TBD

## Final Status

AI VERIFIED: N/A (not yet implemented)
HUMAN ACCEPTED: N/A (not yet implemented)

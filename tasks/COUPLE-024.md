# Couple OS — COUPLE-024

## Identity

Task ID: COUPLE-024
Title: Movie Date Chat
Phase: Phase 5 — Movie Date
Category: Product / Realtime / Chat
Priority: High
Status: PLANNED
Dependency: COUPLE-023

## Objective

Add live chat inside the authorized Movie Date room so both partners can send and receive text messages during a shared Movie Date session.

## User Problem

Couples watching a Movie Date together need a lightweight way to communicate in real time without leaving the shared experience — a quick comment, a reaction to a scene, or coordinating pause/break.

## Product Context

Chat is scoped to a live Movie Date session. It is NOT a generic messaging feature. Messages are ephemeral and scoped to the authorized room. There is no persistent message history; messages exist only while the room is active and are not guaranteed after disconnect/reconnect.

## Existing Architecture

### Must Reuse

- Existing Socket.IO realtime infrastructure (`apps/server/src/realtime/index.ts`)
- Existing `ClientToServerEvents` / `ServerToClientEvents` typed event maps (`packages/contracts/src/events.ts`)
- Existing room authorization: server validates socket membership via `socket.rooms.has(roomKey)` (same path as `playback:update`)
- Existing `movieDateRoom(movieDateId)` room key (`apps/server/src/realtime/rooms.ts`)
- Existing `MovieDateBroadcaster` pattern (`apps/server/src/realtime/broadcast.ts`)
- Existing shared schema conventions (`packages/shared/src/movie-date.ts`)
- Existing mobile socket connection (`apps/mobile/src/lib/realtime.ts`)
- Existing `MovieDateReadinessScreen` (where chat UI will be integrated)
- Existing `RoomPresenceTracker` for sender identity resolution
- Existing `useIdentity` hook for client-side user identity

### Architecture Constraints

- Chat events flow through the SAME Socket.IO server instance
- Room authorization uses the SAME `socket.rooms.has(roomKey)` check as playback
- No separate websocket, no WebRTC, no Redis, no message broker
- No persistent chat storage unless product evidence requires it (currently: live-session-only)
- Chat MUST NOT transmit movie file, movie bytes, local URI, filesystem path, or private local media metadata

## Scope

### In Scope

- Chat message payload definition (sender identity, text content, timestamp, id)
- Client → server chat event
- Server → client chat broadcast
- Room-scoped message routing
- Server-side authorization check (socket must be room member)
- Sender identity resolution (server-derived, not client-claimed)
- Message ordering (server-timestamped)
- Duplicate message handling (client-side id via idempotent display)
- Reconnect semantics (no message replay; chat is live-session-only)
- Error handling (rejected message, unauthorized)
- Mobile chat UI (message list, input, send button)
- Input behavior (text input, keyboard handling, send on submit)
- Loading/sending/failure states
- Regression tests

### Out of Scope

- Persistent message storage or history
- Read receipts or typing indicators
- File/image/media sharing in chat
- Message editing or deletion
- Push notifications
- Chat outside of Movie Date room
- Generic global messaging architecture
- Message search
- Unread message counts after reconnect

## Dependencies

- COUPLE-023 (Playback Synchronization) — must be HUMAN ACCEPTED before implementation begins

**Implementation is currently BLOCKED**: COUPLE-023 is AI VERIFIED but awaiting Product Owner re-test and human acceptance. This task file exists as PLANNED documentation. Implementation must not begin until COUPLE-023 becomes HUMAN_ACCEPTED.

## Acceptance Criteria

1. An authorized partner can send a text message in the Movie Date room.
2. The partner receives the message in real time.
3. Sender identity is server-derived and displayed to the receiver.
4. Unauthorized users cannot send messages to the room.
5. Messages are scoped to the Movie Date room and do not leak to other rooms/couples.
6. Empty or excessively long messages are rejected safely.
7. The chat UI is integrated into the existing Movie Date experience.
8. Temporary disconnect does not corrupt the chat state; reconnect shows the room in a valid state (no fabricated history).
9. No movie file, URI, path, or media metadata is transmitted via chat.
10. Regression tests pass; existing playback/room/media behavior is preserved.

## Technical Context

### Realtime Events

Add to `ClientToServerEvents`:
```
"chat:message": (payload: ChatMessagePayload) => void
```

Add to `ServerToClientEvents`:
```
"chat:message": (payload: ChatMessageBroadcast) => void
```

### Shared Schemas

Add to `packages/shared/src/`:
- `chatMessageSchema` — `{ id, senderId, content, createdAt }`
- `ChatMessage` type export

### Server Handler

In `apps/server/src/realtime/index.ts`, add a `chat:message` handler:
1. Verify `socket.data.user?.id` exists
2. Verify `socket.rooms.has(movieDateRoom(movieDateId))` (same authorization as `playback:update`)
3. Validate payload (non-empty content, max length)
4. Server-generate: `id` (UUID), `createdAt` (nowIso), `senderId` (from socket identity)
5. Broadcast `chat:message` to the room via `io.to(roomKey).emit(...)`

### Mobile UI

Add a chat section to `MovieDateReadinessScreen` (or a sub-component):
- FlatList of messages (scrollable, inverted for chat convention)
- TextInput for composing messages
- Send button (disabled while empty or sending)
- Messages display sender identity + content + timestamp
- KeyboardAvoidingView for proper keyboard behavior on mobile

### Message Lifecycle

```
User A types message
  → client emits "chat:message" with { movieDateId, content }
  → server validates room membership + content
  → server generates { id, senderId, createdAt }
  → server broadcasts to room
  → both clients append to local message list
  → messages exist only in client memory (no persistence)
```

## Data / State Model

### Client State (per device, in-memory only)

```
messages: ChatMessage[]  // append-only during session
```

### Server State

None. The server is a pass-through for message routing. No message persistence, no message queue, no history.

### Persistent State

None. Chat is live-session-only. After the session ends, messages are gone.

### Realtime Events

| Event | Direction | Payload |
|---|---|---|
| `chat:message` | Client → Server | `{ movieDateId, content }` |
| `chat:message` | Server → Client | `{ id, senderId, content, createdAt }` |

## Security / Authorization

- Server validates socket identity (`socket.data.user?.id`) on every message
- Server validates room membership (`socket.rooms.has(roomKey)`) on every message
- Cross-couple messages are rejected (same mechanism as `playback:update`)
- Content is validated: non-empty, max length (e.g., 500 characters)
- Sender identity is server-derived, never client-claimed in broadcast

## Privacy

- Chat messages are text only; no file/media/URI sharing
- Messages are scoped to the authorized Movie Date room
- No message persistence means no server-side chat history to protect
- Cross-couple isolation enforced by room membership check

## Failure / Reconnect Behavior

- If socket disconnects, the message list is lost (live-session-only)
- On reconnect, the room is re-joined but no message history is replayed
- The chat UI resets to empty on reconnect (documented behavior)
- If server rejects a message (unauthorized, invalid content), the client shows an error state
- Socket.IO auto-reconnect is reused; no custom reconnect logic needed for chat

## Performance

- Messages are small payloads (< 1KB each)
- No high-frequency events (user-initiated only)
- No position-event cadence concern
- FlatList with inverted scroll for efficient rendering

## Implementation Requirements

- Preserve existing architecture (Socket.IO, room authorization, event maps)
- Reuse existing realtime infrastructure; do not create a second websocket system
- No persistent chat storage (live-session-only)
- No message broker, no Redis, no WebRTC
- No fake persistence
- No unrelated rewrites
- No silent scope expansion
- Do not transmit media files or local URIs via chat
- Do not upgrade dependencies unnecessarily

## Verification Plan

- `pnpm typecheck`
- `pnpm lint`
- `pnpm test` (unit + integration)
- `pnpm build`
- `pnpm test:postgres` (if DB-related)
- Mobile: two-client real-device chat test

### Regression Verification

- Existing COUPLE-020/021/022/023 tests remain green
- Existing playback synchronization tests pass
- Existing room authorization tests pass
- Existing local media tests pass

### New Test Coverage

- Chat message payload schema validation (valid, empty content rejected, too-long rejected)
- Server handler: valid message broadcast, unauthorized rejection, non-member rejection
- Server handler: sender identity derived from socket, not client
- Mobile: message display, send button behavior, empty-state handling
- Mobile: keyboard behavior, message list rendering
- Integration: two authorized clients exchange messages
- Integration: unauthorized client cannot send messages
- Regression: existing playback/room tests unchanged

## Human Acceptance

### Expected

Product Owner performs a two-device real-device test:
1. USER A and USER B join the same authorized Movie Date.
2. USER A sends a text message.
3. USER B sees the message appear in real time with correct sender identity.
4. USER B sends a reply.
5. USER A sees the reply in real time.
6. Confirm no media/URI/file is transmittable via chat.
7. Confirm chat works during active playback (no interference).
8. Confirm leaving and re-entering the room shows a clean chat state (no fabricated history).
9. Confirm existing Movie Date features (readiness, playback, media) are unaffected.

### Actual

PENDING

### Result

PENDING

## Existing Capability Reused

- Socket.IO server and client (`apps/server/src/realtime/index.ts`, `apps/mobile/src/lib/realtime.ts`)
- Typed event maps (`packages/contracts/src/events.ts`)
- Room authorization via `socket.rooms.has(roomKey)` (same as `playback:update`)
- `movieDateRoom()` room key (`apps/server/src/realtime/rooms.ts`)
- `MovieDateBroadcaster` pattern (`apps/server/src/realtime/broadcast.ts`)
- Shared schema conventions (`packages/shared/src/movie-date.ts`)
- `useIdentity` hook for client identity
- `MovieDateReadinessScreen` for UI integration point
- `RoomPresenceTracker` for participant awareness

## Deliberately Not Reimplemented

- Authentication (COUPLE-010/011)
- Couple authorization (COUPLE-014/015)
- Movie Date creation (COUPLE-020)
- Movie Date room / Socket.IO infrastructure (COUPLE-021)
- Local media selection/playback (COUPLE-022)
- Playback synchronization (COUPLE-023)
- Room presence tracking (COUPLE-021)
- Database persistence for Movie Dates
- Navigation structure
- Design system

## Handoff

### Agent

TBD (implementation agent after COUPLE-023 acceptance)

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

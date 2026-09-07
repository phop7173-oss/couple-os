# Couple OS — COUPLE-026

## Identity

Task ID: COUPLE-026
Title: Movie Date Session Lifecycle
Phase: Phase 5 — Movie Date
Category: Product / Realtime / Lifecycle
Priority: High
Status: PLANNED
Dependency: COUPLE-025

## Objective

Coordinate the existing Movie Date subsystems (creation, room, local media, playback, chat, reactions) into a coherent session lifecycle with authoritative states, cleanup rules, and security boundaries.

## User Problem

Without lifecycle coordination, Movie Date subsystems exist independently. There is no authoritative answer to: "Is this session active?", "What happens when both partners leave?", "When should room state be cleaned up?", "What states can a session be in?". This task adds the minimal coordination layer needed for a complete, predictable Movie Date experience.

## Product Context

This is the final functional task in Phase 5 — Movie Date. After successful human acceptance, Phase 5 is functionally complete. The lifecycle layer does NOT replace existing subsystems; it coordinates them.

## Existing Architecture

### Must Reuse

- Existing Socket.IO realtime infrastructure
- Existing room authorization and presence tracking (`apps/server/src/realtime/presence.ts`)
- Existing `PlaybackStateManager` (`apps/server/src/realtime/playback.ts`)
- Existing chat infrastructure (COUPLE-024)
- Existing reaction infrastructure (COUPLE-025)
- Existing Movie Date creation/start flow (COUPLE-020)
- Existing `MovieDateStatus` enum (`PENDING`, `READY`, `STARTED`, `COMPLETED`)
- Existing `RoomPresenceTracker` for participant presence
- Existing mobile `MovieDateReadinessScreen`

### Architecture Constraints

- Do NOT rewrite existing subsystems
- Do NOT rewrite playback, chat, or reactions
- Do NOT add persistence unless genuinely required (live session state is ephemeral)
- Explicitly distinguish LIVE SESSION STATE from PERMANENT PRODUCT DATA
- The server must not become permanent movie storage

## Scope

### In Scope

- Authoritative session lifecycle states (derived from existing `MovieDateStatus` + room presence)
- Session lifecycle events (broadcast to room)
- Temporary disconnect handling (partner temporarily leaves, can rejoin)
- Reconnect behavior (partner reconnects, resyncs all subsystem state)
- Ending session (manual end or both partners leave)
- Leaving the room (explicit leave, presence removal, cleanup trigger)
- Cleanup rules (when to clear in-memory room state: playback, chat, reactions)
- Stale room/state detection (rooms with no participants)
- Authorization after leaving (cannot send events after leaving)
- Participant presence integration with lifecycle
- Two-client acceptance gate
- Regression tests

### Out of Scope

- Persistent session history
- Session analytics or metrics
- Automatic movie-end detection
- Media file management
- Replaying past sessions
- Session recovery across server restarts
- Automatic cleanup timers (use presence-driven cleanup)

## Dependencies

- COUPLE-025 (Movie Date Reactions) — must be HUMAN ACCEPTED before implementation begins

**Implementation is currently BLOCKED**: COUPLE-025 is not yet implemented. This task file exists as PLANNED documentation. Implementation must not begin until COUPLE-025 becomes HUMAN_ACCEPTED.

## Acceptance Criteria

1. The session has clear lifecycle states visible to both partners.
2. A partner can explicitly leave the Movie Date room.
3. When a partner disconnects, their absence is reflected to the remaining partner.
4. When a disconnected partner reconnects, they resync to the current room state (presence, playback, chat resets).
5. When both partners have disconnected, in-memory room state is cleaned up.
6. After leaving, a partner cannot send playback/chat/reaction events to the room.
7. The session lifecycle coordinates with existing subsystems without rewriting them.
8. Live session state is explicitly distinguished from permanent product data.
9. No persistent session history is created.
10. Regression tests pass; all existing Movie Date features are preserved.

## Technical Context

### Lifecycle States

The session lifecycle builds on the existing `MovieDateStatus` and room presence:

```
Movie Date created (PENDING)
  → Both partners ready (READY)
  → Movie started (STARTED)
  → Active session (both present, playback active, chat active, reactions active)
  → Temporary disconnect (one partner drops, room stays alive)
  → Reconnect (partner returns, resyncs state)
  → Explicit leave (partner leaves, room stays alive if other present)
  → Both disconnected (cleanup triggered)
  → Session end (COMPLETED or explicit end)
```

### Server-Side Session Coordinator

A lightweight `SessionLifecycleManager` on the server:
- Tracks per-room session state (derived from presence + Movie Date status)
- Listens to presence changes (join/disconnect) from `RoomPresenceTracker`
- Triggers cleanup when both partners disconnect
- Does NOT persist session state (ephemeral, like playback)
- Integrates with existing `PlaybackStateManager.clear()` for cleanup

### Session Events

Add to `ServerToClientEvents`:
```
"session:ended": (payload: SessionEndedPayload) => void
```

The `session:ended` event is broadcast when the session is explicitly ended or when cleanup is triggered (both partners disconnected). It signals clients to reset their local Movie Date state.

### Cleanup Rules

When both partners disconnect from a room:
1. `PlaybackStateManager.clear(movieDateId)` — clear playback state
2. Chat messages are already ephemeral (in-memory on clients only)
3. Reactions are already ephemeral (in-memory on clients only)
4. Room presence is already cleaned up by `RoomPresenceTracker.removeSocket()`
5. Broadcast `session:ended` to any late-arriving sockets

When one partner leaves:
1. Presence is updated (partner removed from room)
2. Remaining partner sees updated presence
3. Room stays alive for the remaining partner
4. If the remaining partner also disconnects, full cleanup triggers

### Mobile Integration

Minimal changes to `MovieDateReadinessScreen`:
- Listen for `session:ended` event → reset to setup phase
- "Leave" button already exists; integrate with explicit leave flow
- On reconnect: existing `room:join` resync handles presence + playback
- Chat messages reset on reconnect (already ephemeral)

## Data / State Model

### Client State (per device, in-memory only)

```
sessionActive: boolean  // derived from presence + connection
messages: ChatMessage[]  // reset on reconnect
activeReactions: []  // ephemeral, reset on reconnect
```

### Server State

```
per-room:
  presence: Set<string>  // from RoomPresenceTracker
  playback: PlaybackState  // from PlaybackStateManager
  sessionActive: boolean  // derived: at least one partner present
```

### Persistent State

None for session lifecycle. The `MovieDateRecord` in the database persists (status: STARTED/COMPLETED), but live session state is ephemeral.

### Realtime Events

| Event | Direction | Payload |
|---|---|---|
| `session:ended` | Server → Client | `{ movieDateId, reason }` |

## Security / Authorization

- All existing authorization checks remain enforced
- Leaving a room removes the socket from the Socket.IO room (no more events accepted)
- Re-joining requires re-authorization (same `room:join` flow)
- Cross-couple isolation preserved throughout lifecycle

## Privacy

- Live session state is ephemeral; no server-side session history
- Cleanup destroys all in-memory room state when session ends
- No session data persists to database (only the MovieDateRecord itself)

## Failure / Reconnect Behavior

- Temporary disconnect: room stays alive, partner presence updated, remaining partner sees absence
- Reconnect: partner re-joins, resyncs presence + playback (existing mechanism), chat resets
- Server crash: all in-memory state lost (same as current behavior; no persistence added)
- Both disconnect: cleanup triggers, room state cleared

## Performance

- Session lifecycle adds minimal overhead (presence tracking already exists)
- No polling, no timers, no periodic checks (event-driven from presence changes)
- Cleanup is triggered by disconnect events, not by timers

## Implementation Requirements

- Preserve existing architecture
- Reuse existing subsystems without rewriting
- No persistent session history
- No fake persistence
- No unrelated rewrites
- No silent scope expansion
- Do not upgrade dependencies unnecessarily
- Explicitly distinguish live session state from permanent product data

## Verification Plan

- `pnpm typecheck`
- `pnpm lint`
- `pnpm test` (unit + integration)
- `pnpm build`
- Mobile: two-client real-device lifecycle test

### Regression Verification

- Existing COUPLE-020/021/022/023/024/025 tests remain green
- All existing Movie Date features work unchanged

### New Test Coverage

- Session lifecycle state transitions
- Leave room behavior (presence removed, events rejected)
- Disconnect handling (presence updated, room stays alive)
- Reconnect behavior (resync presence + playback, chat resets)
- Both-disconnect cleanup (playback cleared, session ended)
- `session:ended` event broadcast
- Authorization after leaving (events rejected)
- Integration: full lifecycle from creation through end
- Regression: all existing tests unchanged

## Human Acceptance

### Expected

Product Owner performs a two-device real-device test:
1. USER A and USER B join the same Movie Date.
2. Both partners see each other's presence.
3. USER A sends a chat message, USER B sees it.
4. USER A taps a reaction, USER B sees it.
5. USER B explicitly leaves the Movie Date.
6. USER A sees USER B's absence in the room.
7. USER B re-joins the same Movie Date.
8. USER B resyncs to the current state (presence, playback position).
9. USER B's chat history is empty (reconnected fresh).
10. Both partners disconnect.
11. Confirm room state is cleaned up (re-joining starts fresh).
12. Confirm all existing features (readiness, playback, chat, reactions) are unaffected by lifecycle changes.

### Actual

PENDING

### Result

PENDING

## Movie Date Completion Boundary

COUPLE-026 is the final functional task in Phase 5 — Movie Date.

After successful human acceptance of COUPLE-026:
- Movie Date Phase 5 is functionally complete
- COUPLE-027 begins Phase 6 — Memories
- Do NOT call 024, 025, or 026 individually "Movie Date complete"

The completion boundary is: COUPLE-020 through COUPLE-026 form the Movie Date functional chain. COUPLE-026 is the final lifecycle task.

## Existing Capability Reused

- Socket.IO server and client
- Typed event maps (`packages/contracts/src/events.ts`)
- Room authorization via `socket.rooms.has(roomKey)`
- `movieDateRoom()` room key
- `RoomPresenceTracker` for participant presence
- `PlaybackStateManager` for playback state + cleanup
- Existing `MovieDateStatus` enum
- Mobile `MovieDateReadinessScreen` (leave button, reconnect handling)
- COUPLE-024 chat infrastructure
- COUPLE-025 reaction infrastructure
- Existing room join/ack mechanism

## Deliberately Not Reimplemented

- Authentication (COUPLE-010/011)
- Couple authorization (COUPLE-014/015)
- Movie Date creation (COUPLE-020)
- Movie Date room / Socket.IO infrastructure (COUPLE-021)
- Local media selection/playback (COUPLE-022)
- Playback synchronization (COUPLE-023)
- Chat messaging (COUPLE-024)
- Reactions (COUPLE-025)
- Room presence tracking (COUPLE-021)
- Database schema changes
- Navigation structure
- Design system

## Handoff

### Agent

TBD (implementation agent after COUPLE-025 acceptance)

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

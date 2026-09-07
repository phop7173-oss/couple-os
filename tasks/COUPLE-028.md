# Couple OS — COUPLE-028

## Identity

Task ID: COUPLE-028
Title: Memory Creation
Phase: Phase 6 — Memories
Category: Product / UI / Memories
Priority: High
Status: PLANNED
Dependency: COUPLE-027

## Objective

Implement the user-facing memory creation flow using the foundational data model, API, and store established by COUPLE-027.

## User Problem

After the memory foundation exists, couples need a practical way to create memories — entering a title, optional description, selecting a source type, and persisting the memory to their shared collection.

## Product Context

Memory creation is the first interactive Memories feature. It builds on the COUPLE-027 foundation (schema, store, API, contracts) and provides the mobile UI for creating a memory. The timeline/list view (COUPLE-029) is a separate task.

## Existing Architecture

### Must Reuse

- COUPLE-027 memory foundation (schema, store, API, contracts)
- Existing mobile navigation patterns
- Existing form patterns (see `MovieDateReadinessScreen` create flow)
- Existing `useCouple` hook for couple identity
- Existing `useIdentity` hook for user identity
- Existing API client patterns (`apps/mobile/src/lib/api.ts`)
- Existing `EmptyState` component
- Existing `colors` theme constants
- Existing error handling patterns (inline form errors, loading states)

### Architecture Constraints

- Memory creation uses the existing COUPLE-027 API routes
- Authorization is couple-membership-based (same as all couple-scoped features)
- Client never fabricates `coupleId` (server resolves from membership)
- No silent scope expansion beyond creation

## Scope

### In Scope

- Mobile "Create Memory" screen/form
- Title input (required)
- Description input (optional)
- Source type selection (movie_date, date, standalone)
- Optional source reference (link to a Movie Date or date by id)
- Validation (title required, max length)
- API integration (POST /api/memories)
- Loading, success, error, and validation states
- Navigation to create screen from MemoriesScreen
- Navigation back to memories list after creation
- Regression tests

### Out of Scope

- Memory timeline/list view (COUPLE-029)
- Memory editing or deletion (future task)
- Memory detail view (future task, or minimal in COUPLE-029)
- Memory media/attachments
- Memory sharing
- Auto-generation of memories from sessions
- Rich memory creation from Movie Date completion (future enhancement)

## Dependencies

- COUPLE-027 (Memory Foundation) — must be HUMAN ACCEPTED before implementation begins

**Implementation is currently BLOCKED**: COUPLE-027 is not yet implemented. This task file exists as PLANNED documentation. Implementation must not begin until COUPLE-027 becomes HUMAN_ACCEPTED.

## Acceptance Criteria

1. A user can navigate to a "Create Memory" screen from the Memories area.
2. The user can enter a title (required) and optional description.
3. The user can select a source type.
4. The user can optionally link to a Movie Date or date by entering its id.
5. Submitting the form creates the memory via the API.
6. Validation errors are shown inline (empty title, too-long title).
7. API errors are shown to the user with a clear message.
8. On success, the user is returned to the Memories list.
9. The created memory appears in the couple's memory list.
10. Both partners can see the created memory.
11. Regression tests pass; existing features are unaffected.

## Technical Context

### Create Memory Screen

A new screen or modal within the Memories area:

```typescript
function CreateMemoryScreen(): React.JSX.Element {
  // Title input (required, max 120 chars)
  // Description input (optional, max 500 chars)
  // Source type picker (movie_date | date | standalone)
  // Optional source ID input (shown when source type is movie_date or date)
  // Submit button
  // Loading state
  // Validation errors
  // Cancel/back navigation
}
```

### API Integration

```typescript
POST /api/memories
Body: { title, description?, sourceType, sourceId? }
Response: Memory (the created memory)
```

Uses the existing API client pattern from `apps/mobile/src/lib/api.ts`.

### Navigation

- MemoriesScreen gets a "Create Memory" button
- Tapping navigates to the create screen
- After successful creation, navigates back to MemoriesScreen
- MemoriesScreen refreshes its list to show the new memory

### Form Behavior

- Title field: TextInput, required, max 120 characters, auto-capitalize sentences
- Description field: TextInput, optional, max 500 characters, multiline
- Source type: picker/buttons (movie_date | date | standalone)
- Source ID: TextInput, shown only when source type is movie_date or date, placeholder explains format
- Submit: disabled while loading, validates before submit
- Keyboard: ScrollView with `keyboardShouldPersistTaps="handled"`

## Data / State Model

### Client State (mobile)

```
form: {
  title: string
  description: string
  sourceType: "movie_date" | "date" | "standalone"
  sourceId: string
}
```

### Server State

Memory is persisted via COUPLE-027's MemoryStore.

### Persistent State

Memory record in PostgreSQL (created via COUPLE-027 API).

## Security / Authorization

- Create requires authentication
- Create requires couple membership (server resolves coupleId)
- Client never sends coupleId (server derives from membership)
- Cross-couple creation is rejected (same as all couple-scoped features)

## Privacy

- Memory content is user-provided text only
- No automatic data capture
- Memory is couple-scoped; not visible to non-members

## Failure / Reconnect Behavior

- API failures show inline error message with retry
- Network errors during creation show error state
- No realtime component for memory creation
- Form state is lost on navigation away (standard mobile pattern)

## Performance

- Single API call for creation
- No heavy computation
- Form validation is client-side (immediate feedback)

## Implementation Requirements

- Preserve existing architecture
- Reuse COUPLE-027 foundation without modification
- No fake persistence
- No unrelated rewrites
- No silent scope expansion
- Do not upgrade dependencies unnecessarily
- Follow existing mobile UI patterns and conventions

## Verification Plan

- `pnpm typecheck`
- `pnpm lint`
- `pnpm test` (unit + integration)
- `pnpm build`
- Mobile: create memory flow test

### Regression Verification

- Existing COUPLE-020/021/022/023/024/025/026/027 tests remain green
- All existing features work unchanged

### New Test Coverage

- CreateMemoryScreen: form renders correctly
- CreateMemoryScreen: validation (empty title, max length)
- CreateMemoryScreen: successful creation → navigates back
- CreateMemoryScreen: API error → shows error message
- CreateMemoryScreen: loading state during submission
- CreateMemoryScreen: source type selection
- CreateMemoryScreen: source ID field visibility
- Mobile: MemoriesScreen shows create button
- Mobile: MemoriesScreen refreshes after creation
- Integration: create and verify in list

## Human Acceptance

### Expected

Product Owner verifies:
1. Navigate to Memories → tap "Create Memory" → form appears.
2. Enter a title and optional description.
3. Select a source type.
4. Submit → memory is created and appears in the list.
5. Both partners can see the created memory.
6. Empty title shows validation error.
7. API error shows clear error message.
8. Cancel/back returns to Memories list without creating.
9. Existing Movie Date, date, and other features are unaffected.

### Actual

PENDING

### Result

PENDING

## Existing Capability Reused

- COUPLE-027 memory foundation (schema, store, API, contracts)
- Mobile navigation patterns
- `useCouple` hook
- `useIdentity` hook
- API client patterns (`apps/mobile/src/lib/api.ts`)
- `EmptyState` component
- `colors` theme constants
- Form patterns from `MovieDateReadinessScreen`

## Deliberately Not Reimplemented

- Authentication (COUPLE-010/011)
- Couple authorization (COUPLE-014/015)
- Memory foundation (COUPLE-027)
- Movie Date creation/room/playback/chat/reactions/lifecycle (COUPLE-020 through COUPLE-026)
- Date creation/listing (COUPLE-016/017)
- Memory timeline/list view (COUPLE-029)
- Navigation shell
- Design system
- Database infrastructure

## Handoff

### Agent

TBD (implementation agent after COUPLE-027 acceptance)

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

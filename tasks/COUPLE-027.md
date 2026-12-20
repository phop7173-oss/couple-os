# Couple OS — COUPLE-027

## Identity

Task ID: COUPLE-027
Title: Memory Foundation
Phase: Phase 6 — Memories
Category: Product / Data / Memories
Priority: High
Status: PLANNED
Dependency: COUPLE-026

## Objective

Establish the foundational data model, database schema, API boundary, shared contracts, and mobile navigation for the Memories feature, building on the existing Couple OS architecture.

## User Problem

Couples accumulate meaningful experiences — dates, Movie Dates, shared moments — but have no place to collect and revisit them. Memories provide a personal, couple-scoped collection of meaningful experiences that persist beyond individual sessions.

## Product Context

This is the first task in Phase 6 — Memories. It depends on COUPLE-026 (Movie Date lifecycle) being HUMAN ACCEPTED. Memories are a new product area, not an extension of Movie Date.

Memories are couple-scoped entities that reference or capture meaningful experiences. A Memory might reference a completed Movie Date, a shared date, or be a standalone entry. The foundation must support multiple memory source types without assuming all memories come from Movie Dates.

## Existing Architecture

### Must Reuse

- Existing authentication (`apps/server/src/plugins/auth.ts`)
- Existing couple authorization (`apps/server/src/routes/couples.ts`, couple store)
- Existing database infrastructure (`packages/db/` — Drizzle ORM, PostgreSQL)
- Existing schema patterns (`packages/db/src/schema.ts`)
- Existing API route patterns (`apps/server/src/routes/`)
- Existing shared type conventions (`packages/shared/src/`)
- Existing contract patterns (`packages/contracts/src/http.ts`)
- Existing mobile navigation (`apps/mobile/src/navigation/routes.ts`)
- Existing `MemoriesScreen` placeholder (`apps/mobile/src/screens/MemoriesScreen.tsx`)
- Existing couple identity model (`useCouple` hook)

### Architecture Constraints

- Memories are couple-scoped (belong to the couple, not individual users)
- Authorization is couple-membership-based (same as dates and Movie Dates)
- Database persistence via existing Drizzle/PostgreSQL infrastructure
- No assumption that memories contain movie files (Movie Date media remains local)
- If a memory references a Movie Date, it stores only metadata (id, name, date), never media bytes

## Scope

### In Scope

- Memory domain model (id, coupleId, title, description, sourceType, sourceId, createdAt, updatedAt)
- Memory source types (initially: "movie_date", "date", "standalone")
- Database schema (Drizzle table definition)
- Database migration
- Memory store interface + in-memory implementation
- PostgreSQL memory store (following existing patterns)
- API routes (CRUD basics: create, get, list for couple)
- Shared contracts (request/response schemas)
- Shared type exports
- Mobile navigation integration (Memory detail/create routes)
- Basic MemoriesScreen upgrade (list placeholders, create entry point)
- Couple authorization for all memory operations
- Tests (store, API, contracts, mobile)

### Out of Scope

- Memory creation flow with rich UI (COUPLE-028)
- Memory timeline/list UX (COUPLE-029)
- Memory editing or deletion (future task)
- Memory media/attachments (future task)
- Memory sharing
- Memory search
- Memory categories or tags
- Auto-generation of memories from sessions

## Dependencies

- COUPLE-026 (Movie Date Session Lifecycle) — must be HUMAN ACCEPTED before implementation begins

**Implementation is currently BLOCKED**: COUPLE-026 is not yet implemented. This task file exists as PLANNED documentation. Implementation must not begin until COUPLE-026 becomes HUMAN_ACCEPTED.

## Acceptance Criteria

1. A memory can be created and persisted in the database.
2. A memory belongs to a couple (couple-scoped).
3. Both partners can list their couple's memories.
4. Both partners can view a specific memory.
5. Unauthorized users (not in the couple) cannot access the memory.
6. The memory model supports source types (movie_date, date, standalone).
7. The database schema is migrated successfully.
8. API routes follow existing patterns and conventions.
9. Shared types are exported from `@couple-os/shared`.
10. Regression tests pass; existing features are unaffected.

## Technical Context

### Domain Model

```typescript
interface Memory {
  id: string;              // UUID, primary key
  coupleId: string;        // FK to couples table
  title: string;           // user-provided or derived
  description?: string;    // optional user-provided text
  sourceType: "movie_date" | "date" | "standalone";
  sourceId?: string;       // optional reference to source entity id
  createdAt: string;       // ISO-8601 timestamp
  updatedAt: string;       // ISO-8601 timestamp
}
```

### Database Schema

```sql
CREATE TYPE memory_source_type AS ENUM ('movie_date', 'date', 'standalone');

CREATE TABLE memories (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id),
  title TEXT NOT NULL,
  description TEXT,
  source_type memory_source_type NOT NULL DEFAULT 'standalone',
  source_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

Drizzle schema in `packages/db/src/schema.ts`:
```typescript
export const memorySourceTypeEnum = pgEnum("memory_source_type", [
  "movie_date", "date", "standalone"
]);

export const memories = pgTable("memories", {
  id: text("id").primaryKey(),
  coupleId: text("couple_id").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  sourceType: memorySourceTypeEnum("source_type").notNull().default("standalone"),
  sourceId: text("source_id"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});
```

### Store Interface

```typescript
interface MemoryStore {
  create(input: { id, coupleId, title, description?, sourceType, sourceId? }): Promise<MemoryRecord>;
  getById(id: string): Promise<MemoryRecord | null>;
  listForCouple(coupleId: string): Promise<MemoryRecord[]>;
  // Future: update, delete, etc.
}
```

### API Routes

```
POST   /api/memories          — create a memory
GET    /api/memories/:id      — get a memory by id
GET    /api/memories          — list memories for the couple
```

All routes require authentication and couple authorization (same pattern as dates/Movie Dates).

### Shared Contracts

Add to `packages/contracts/src/http.ts`:
- `createMemoryBodySchema`
- `createMemoryResponseSchema`
- `getMemoryResponseSchema`
- `listMemoriesResponseSchema`
- Route definitions in `httpRoutes`

### Mobile Navigation

Add routes:
```typescript
memoryDetail: "/memory/:id",
memoryCreate: "/memory/create",
```

### MemoriesScreen Upgrade

Replace the placeholder `EmptyState` with:
- "No memories yet — create your first memory" when list is empty
- List of memory cards when memories exist
- "Create Memory" entry point button

## Data / State Model

### Persistent State

Memories are persisted in PostgreSQL. This is the one area where persistence IS required (memories must survive app restarts, unlike live session state).

### Client State (mobile)

```
memories: Memory[]  // cached list from API
currentMemory: Memory | null  // viewed memory
```

### Server State

None beyond the database. No in-memory session state for memories.

## Security / Authorization

- All memory operations require authentication
- All memory operations require couple membership (same as dates/Movie Dates)
- `coupleId` is resolved server-side from the authenticated user's membership (never from client)
- Cross-couple memory access is rejected
- `sourceId` references are validated only at creation time (not enforced as FK to avoid cross-table coupling)

## Privacy

- Memories are couple-scoped; only the couple's partners can see them
- No memory data is shared outside the couple
- Memory content is user-provided text; no automatic media capture

## Failure / Reconnect Behavior

- Memories are persisted; reconnect/reload does not lose data
- API failures surface clear error messages
- Network errors during creation show retry state
- No realtime component for memories (HTTP only)

## Performance

- Memory list is small per couple (dozens, not thousands)
- No pagination needed initially
- No search or filtering initially
- Simple list query is sufficient

## Implementation Requirements

- Preserve existing architecture
- Reuse existing DB, API, contract, and mobile patterns
- No fake persistence (real database)
- No unrelated rewrites
- No silent scope expansion
- Do not assume memories contain movie files
- Do not mix Movie Date media architecture into Memories
- Do not upgrade dependencies unnecessarily

## Verification Plan

- `pnpm typecheck`
- `pnpm lint`
- `pnpm test` (unit + integration)
- `pnpm build`
- `pnpm test:postgres` (database tests)

### Regression Verification

- Existing COUPLE-020/021/022/023/024/025/026 tests remain green
- All existing features work unchanged

### New Test Coverage

- Memory store: create, getById, listForCouple
- Memory store: couple isolation (cross-couple rejection)
- API routes: create memory (valid, unauthorized, invalid)
- API routes: get memory (valid, not found, forbidden)
- API routes: list memories (valid, empty, forbidden)
- Contracts: schema validation
- Mobile: MemoriesScreen renders list, empty state, create button
- Integration: full create-and-list flow

## Human Acceptance

### Expected

Product Owner verifies:
1. The database migration runs successfully.
2. A memory can be created via the API.
3. Both partners can list their memories.
4. A non-member cannot access another couple's memories.
5. The MemoriesScreen shows the correct state (empty/list).
6. Existing Movie Date and date features are unaffected.
7. All verification gates pass.

### Actual

PENDING

### Result

PENDING

## Existing Capability Reused

- Authentication middleware (`apps/server/src/plugins/auth.ts`)
- Couple store + authorization (`packages/db/src/couples/`)
- Drizzle ORM + PostgreSQL (`packages/db/`)
- Schema patterns (`packages/db/src/schema.ts`)
- API route patterns (`apps/server/src/routes/`)
- HTTP contract patterns (`packages/contracts/src/http.ts`)
- Shared type patterns (`packages/shared/src/`)
- Mobile navigation (`apps/mobile/src/navigation/routes.ts`)
- `MemoriesScreen` placeholder (`apps/mobile/src/screens/MemoriesScreen.tsx`)
- `useCouple` hook for couple identity

## Deliberately Not Reimplemented

- Authentication (COUPLE-010/011)
- Couple authorization (COUPLE-014/015)
- Movie Date creation/room/playback/chat/reactions/lifecycle (COUPLE-020 through COUPLE-026)
- Date creation/listing (COUPLE-016/017)
- Navigation shell
- Design system
- Database infrastructure

## Handoff

### Agent

TBD (implementation agent after COUPLE-026 acceptance)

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

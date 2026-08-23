# COUPLE-012 — Couple OS Application Shell & Dashboard

## Identity

Task ID: COUPLE-012
Title: Couple OS Application Shell & Dashboard
Category: PRODUCT / APPLICATION SHELL
Priority: P0
State: APPROVED_FOR_IMPLEMENTATION

Dependency:
- COUPLE-011

Dependency Status:
- AI VERIFIED
- HUMAN ACCEPTANCE REQUIRED

---

# Objective

Transform the current Movie Date-first application into the first real Couple OS application shell.

The application must become a couple-centered product rather than a Movie Date prototype.

This task establishes the primary Home/Dashboard experience and the application information architecture.

This task does NOT implement the complete Couple OS product.

---

# Source of Truth

Before implementation, read:

1. AGENTS.md
2. docs/PRODUCT.md
3. docs/product/MASTER_SPEC.md
4. docs/product/PRINCIPLES.md
5. docs/product/FEATURE_MAP.md
6. docs/product/USER_FLOWS.md
7. docs/architecture/ARCHITECTURE.md
8. docs/design/DESIGN_SYSTEM.md
9. docs/design/ASSET_STRATEGY.md
10. docs/engineering/DEVELOPMENT_WORKFLOW.md
11. docs/engineering/TESTING_STRATEGY.md
12. docs/roadmap/PRODUCTION_ROADMAP.md
13. docs/roadmap/TASK_DEPENDENCIES.md
14. this task

Then inspect the existing implementation and tests before changing anything.

The documentation defines the long-term direction.

This task defines the immediate implementation scope.

Do not invent unrelated requirements.

---

# Current State

COUPLE-011 established and verified:

- authenticated identity boundary
- couple/movie-date membership authorization
- PostgreSQL persistence
- Movie Date readiness persistence
- realtime readiness synchronization
- authenticated API behavior
- authenticated realtime behavior

The existing Movie Date functionality must remain working.

Do not regress it.

---

# Product Direction

Couple OS is a private shared digital space for couples.

It is NOT:

- a generic dashboard
- a generic social network
- a generic messaging application
- a generic AI application
- only a Movie Date application

Movie Date is an important experience inside Couple OS.

The application shell must therefore establish the broader Couple OS product.

---

# Primary Outcome

The mobile application should open into a Couple OS Home/Dashboard.

The shell should establish these major areas:

- Home
- Cinema
- Dates
- Memories
- Couple
- Settings

Only functionality that is actually implemented should be functional.

Future functionality must use honest setup/empty states.

Do not create fake production data.

---

# Dashboard

Create a mobile-first Couple OS dashboard containing appropriate sections for:

## Couple Header

Show authenticated/shared couple information when it is genuinely available.

If couple information is not yet available:

- show an honest setup state
- do not fabricate names
- do not fabricate relationship statistics
- do not fabricate partner data

The layout must already allow the future couple identity system to plug into it.

## Upcoming / Pending

Create the dashboard area where upcoming shared activities will eventually appear.

Dates are not yet implemented.

Therefore:

- do not create fake dates
- do not create fake database records
- show a deliberate empty/setup state

The structure must allow future Date data to plug in without redesigning the dashboard.

## Cinema

Provide a clear entry point to the existing Movie Date experience.

The Cinema entry must open the existing Movie Date functionality.

Do not duplicate the Movie Date backend.

Do not rewrite the Movie Date system unless integration genuinely requires it.

## Memories

Provide a dashboard entry/state for Memories.

Memories are not yet implemented.

Use an intentional empty/setup state.

Do not create fake memories.

## Dates

Provide a dashboard entry/state for Dates.

Dates are not yet implemented.

Use an intentional empty/setup state.

Do not create fake dates.

## Couple

Provide an entry point for the couple/partner area.

Do not implement the complete couple-management system in this task.

## Settings

Provide a Settings entry point.

Do not implement unrelated settings functionality.

---

# Navigation

Establish the application-level navigation required for the shell.

Conceptually support:

- Home
- Cinema
- Dates
- Memories
- Couple
- Settings

Only implemented functionality should be interactive.

Future areas may show intentional setup/unavailable states.

Navigation must not bypass authentication or authorization.

---

# Existing Movie Date

Preserve the currently working Movie Date flow.

Preserve:

- Movie Date creation
- Movie Date room
- identity verification
- membership authorization
- readiness
- readiness persistence
- realtime readiness synchronization

The Movie Date experience may be moved under the new Cinema area.

Do not redesign the Movie Date room in this task.

Do not implement:

- playback
- local media
- synchronization
- chat
- reactions

Those belong to later tasks.

---

# UI Direction

This is NOT the final visual-polish phase.

However, the application shell must already feel coherent.

Use:

- mobile-first layout
- clean hierarchy
- warm relationship-oriented feeling
- modern interface
- consistent spacing
- clear typography
- usable touch targets
- appropriate loading states
- appropriate empty states
- appropriate error states

Follow:

docs/design/DESIGN_SYSTEM.md
docs/design/ASSET_STRATEGY.md

Do not invent a separate visual language.

Do not randomly add icons, illustrations, characters, animations, or assets.

Final visual polish will happen in the dedicated design phase.

---

# Assets

If an asset is required:

1. inspect the asset strategy
2. reuse an existing approved asset if possible
3. if a new asset is required, document the requirement
4. use a simple temporary implementation only when necessary

Do not build the complete asset library in this task.

---

# Backend

Only modify the backend when genuinely required by the application shell.

Do not create fake dashboard APIs.

Do not create duplicate endpoints.

Do not create unnecessary backend architecture.

Use existing authenticated APIs where possible.

---

# Database

Do not create future product tables merely to make the dashboard look populated.

Do not create fake:

- dates
- memories
- couples
- activities

Existing PostgreSQL behavior must remain unchanged.

---

# Contracts

Use existing shared contracts.

If a new contract is genuinely required:

- place it in the correct contracts package
- avoid duplicated client/server types
- use runtime validation where required

---

# Testing

Add or update tests for the behavior introduced by this task.

At minimum verify:

- dashboard renders
- application shell renders
- navigation renders
- Cinema/Movie Date entry remains accessible
- existing Movie Date behavior remains intact
- authenticated state is handled correctly
- empty/setup states do not crash
- unauthorized functionality is not exposed
- existing regression tests remain passing

Tests must test real behavior.

Do not add meaningless tests.

---

# Verification

Run:

    pnpm typecheck
    pnpm lint
    pnpm test
    pnpm build

If relevant mobile verification is available, also verify:

- application launches
- dashboard appears
- navigation works
- Cinema opens
- Movie Date still works

If a required verification step cannot run because of the environment, report:

    ENVIRONMENT BLOCKED

Never claim success for a test that did not execute.

---

# Manual Product Owner Test

After AI verification, stop and give the Product Owner manual testing instructions.

The Product Owner must verify:

1. App opens to Couple OS Home/Dashboard.
2. Dashboard looks coherent.
3. Couple context is understandable.
4. Cinema/Movie Date is accessible.
5. Existing Movie Date flow still works.
6. Navigation works.
7. Dates shows an honest setup/empty state.
8. Memories shows an honest setup/empty state.
9. Couple area does not pretend to have unavailable functionality.
10. No fake production data appears.
11. No obvious crashes occur.
12. Mobile layout is usable.

Do NOT mark HUMAN ACCEPTED.

---

# Scope Protection

DO NOT implement:

- Date creation
- Date persistence
- Date planning
- Calendar
- Timeline
- Memories backend
- Memory creation
- Couple membership lifecycle
- Couple profile management
- Local media
- Movie playback
- Playback synchronization
- Movie Date chat
- Movie Date reactions
- subscriptions
- payments
- recommendations
- AI relationship features
- production infrastructure
- final visual polish

Those belong to later tasks.

---

# Architecture Protection

Do not:

- replace Expo/React Native
- replace Fastify
- replace Socket.IO
- replace Drizzle
- replace PostgreSQL
- introduce microservices
- introduce unnecessary dependencies
- create custom authentication
- weaken authorization
- bypass tests
- rewrite unrelated architecture

---

# Existing Behavior Protection

Before modifying existing screens:

- inspect the implementation
- inspect related tests
- understand current routing
- understand Movie Date dependencies
- preserve accepted behavior

After implementation, verify Movie Date again.

---

# Documentation

If this task changes architecture or established product behavior:

- update the appropriate documentation
- explain the change
- do not silently rewrite product requirements
- do not change the dependency map without justification

If no documentation change is required, state that in the final report.

---

# Final Report

The implementation agent must report:

## Implemented

Exactly what was built.

## Files Changed

Relevant files.

## Verification

Every command executed and its result.

## Manual Test Instructions

Concise instructions for the Product Owner.

## Environment Blockers

Anything that could not be verified.

## Architecture Deviations

Any deviation from the approved architecture.

## Scope Protection

Confirm that unrelated future features were not implemented.

## Known Limitations

Remaining limitations.

## Next Recommended Task

COUPLE-013, unless a dependency or blocker requires otherwise.

## AI VERIFIED

Only what was actually verified.

## HUMAN ACCEPTED

Leave empty.

---

# Definition of Done

COUPLE-012 is complete only when:

- Couple OS dashboard exists
- application no longer treats Movie Date as the entire application
- navigation foundation exists
- Cinema/Movie Date remains accessible
- existing Movie Date functionality is preserved
- empty/setup states are honest
- no fake production data exists
- typecheck passes
- lint passes
- tests pass
- build passes
- mobile verification is performed when possible
- no secrets are introduced
- no unrelated features are implemented
- documentation remains consistent
- manual acceptance instructions are provided
- HUMAN ACCEPTED remains empty

---

# Completion State

Report exactly:

COUPLE-012

AI VERIFIED: YES/NO

HUMAN ACCEPTED:

STATUS:
COMPLETE / ENVIRONMENT BLOCKED / FAILED

NEXT DEPENDENCY-SAFE TASK:
COUPLE-013

The agent must stop after COUPLE-012.

Do not automatically implement COUPLE-013.

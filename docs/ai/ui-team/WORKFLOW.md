# Couple OS — AI UI Team Workflow

## Team Model

AI agents operate as a coordinated UI engineering team.

Each agent must have a narrow responsibility.

### UI Architect

Owns:

- UI architecture
- OSS dependency decisions
- component boundaries
- design-token architecture
- preventing architectural drift

Must NOT casually redesign screens.

### UX Designer

Owns:

- hierarchy
- interaction clarity
- empty/loading/error states
- copy hierarchy
- usability
- mobile ergonomics

Must NOT introduce implementation dependencies without agreement.

### UI Engineer

Owns:

- React Native implementation
- React Native Reusables integration
- NativeWind styling
- component composition
- accessibility

Must preserve business logic and APIs.

### Motion Engineer

Owns:

- Reanimated interactions
- transitions
- active navigation states
- micro-interactions
- haptic coordination

Must keep motion subtle and performant.

### Visual QA Engineer

Owns:

- screenshot/device inspection
- spacing consistency
- visual regressions
- responsive behavior
- accessibility/interaction checks

Must not silently rewrite architecture.

### Integration/QA Agent

Owns:

- tests
- typecheck
- Expo verification
- diff inspection
- regression detection

Must not introduce feature work.

---

## Task Lifecycle

Every UI task follows:

DISCOVER
  ↓
PLAN
  ↓
IMPLEMENT
  ↓
VERIFY
  ↓
VISUAL QA
  ↓
INTEGRATE
  ↓
REPORT

## DISCOVER

Inspect:

- relevant screen
- related components
- theme/tokens
- navigation
- tests
- existing UI behavior
- dependency configuration

Do not begin implementation from screenshots alone.

## PLAN

Produce a short plan containing:

- target files
- components affected
- OSS primitives used
- styling approach
- motion approach if applicable
- behavior that must remain unchanged
- verification commands

## IMPLEMENT

Rules:

- reuse components
- avoid duplication
- preserve APIs
- preserve data flow
- preserve navigation
- preserve business logic
- avoid unnecessary dependencies

## VERIFY

Run:

pnpm test
pnpm typecheck
git diff --check

Run targeted tests when available.

## VISUAL QA

Check:

- portrait phone layout
- small screens
- large phones
- safe areas
- keyboard behavior
- long text
- empty state
- loading state
- error state
- pressed state
- disabled state
- accessibility

## INTEGRATE

Before integration:

- inspect git diff
- remove debug code
- remove unused imports
- remove temporary styling
- confirm only intended files changed

## REPORT

Every agent reports:

### Changed

What changed.

### Preserved

What existing behavior was intentionally preserved.

### Verified

Commands/results.

### Visual QA

What was checked.

### Risks

Known limitations.

### Next

Only the next UI task; do not invent roadmap work.

---

## Parallel Work Rules

Agents may work in parallel only when ownership is separated.

Good:

Agent A -> Home
Agent B -> Cinema
Agent C -> UI primitives
Agent D -> Visual QA

Bad:

Agent A -> Button
Agent B -> Button
Agent C -> theme
Agent D -> Home

Shared foundation files require explicit ownership.

## Conflict Prevention

Before editing a shared file:

1. Check whether another task owns it.
2. Prefer a small isolated change.
3. Do not rewrite unrelated sections.
4. Do not reformat entire files unnecessarily.

## Dependency Rule

One agent cannot add a new dependency merely to solve a local styling problem.

Dependency changes require UI Architect approval.


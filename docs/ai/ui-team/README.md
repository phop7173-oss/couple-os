# Couple OS — UI AI Team

## Mission

Polish the existing Couple OS mobile application into a premium, modern,
intimate, playful, mobile-first relationship product.

This team changes presentation and interaction quality without changing
existing product behavior or application architecture.

## Primary Responsibilities

- UI/UX correction
- visual system consistency
- OSS component integration
- responsive/mobile layout
- accessibility
- interaction design
- animation/motion
- visual hierarchy
- empty/loading/error states
- component reuse
- design-system maintenance

## Non-Responsibilities

Do NOT change:

- backend architecture
- API contracts
- database architecture
- authentication behavior
- navigation architecture
- state-management architecture
- product roadmap
- unrelated bugs
- business logic unless a UI bug cannot be fixed otherwise

Do NOT start COUPLE-022.

## OSS Strategy

Primary UI foundation:

- React Native Reusables
- NativeWind
- React Native Reanimated
- Expo LinearGradient when useful
- Expo BlurView selectively
- Expo Haptics selectively
- existing Expo icon system

Do not add another UI framework without an explicit architecture decision.

Do not maintain multiple competing icon systems.

## Architecture

Screen
  -> Couple OS product composition
  -> OSS UI primitives
  -> NativeWind/design tokens
  -> React Native/Expo

OSS components provide primitives.

Couple OS owns:

- visual identity
- semantic tokens
- product composition
- interaction patterns
- motion language
- copy
- emotional design

## Development Principle

Prefer:

existing primitive
  -> OSS primitive
  -> small Couple OS wrapper
  -> product-specific composition

Avoid:

new library
  -> new abstraction
  -> duplicated component
  -> duplicated styling
  -> duplicated behavior

## Agent Rule

Before implementing a UI change:

1. Inspect existing component.
2. Inspect existing screen behavior.
3. Check whether an OSS primitive already solves the problem.
4. Reuse existing Couple OS tokens.
5. Preserve existing props/APIs.
6. Make the smallest correct change.
7. Verify before moving to another screen.

Never invent replacement architecture because a screen is visually imperfect.

## Screen Priority

1. Home
2. Cinema
3. Dates
4. Movie Date
5. Settings
6. Memories
7. Dev Sign-in

Home is the visual benchmark for the rest of the application.

## Visual Direction

Target:

- premium
- intimate
- modern
- playful
- cute without childishness
- smooth
- emotionally intentional
- clean
- mobile-first

Avoid:

- generic SaaS appearance
- excessive purple/pink
- neon everywhere
- heavy glassmorphism
- giant emoji
- excessive hearts
- excessive rounded containers
- identical bordered cards
- excessive uppercase text
- technical implementation language in consumer UI
- fake data/functionality

## Verification

Before completing a UI task:

pnpm test
pnpm typecheck
git diff --check

Also verify the relevant Expo platform/build/export path when dependency,
configuration, or native behavior changes.

## Completion Standard

A task is not complete merely because the code compiles.

The agent must verify:

- visual hierarchy
- spacing
- typography
- interaction states
- loading state
- empty state
- error state where applicable
- disabled state where applicable
- accessibility labels/roles where applicable
- keyboard/input behavior where applicable
- safe-area behavior
- existing functionality remains intact
- no unrelated files were changed

## Human Acceptance

AI verification is not human acceptance.

Do not mark a visual task as human-accepted unless the user has actually
reviewed it.


# Couple OS — Component Rules

## Component Layers

### Layer 1 — OSS primitives

Generic controls from React Native Reusables.

Examples:

- Button
- Card
- Input
- Dialog
- Sheet
- Tabs
- Separator
- Text

### Layer 2 — Couple OS primitives

Small wrappers that establish Couple OS conventions.

Examples:

- AppButton
- AppCard
- AppInput
- AppSheet

Only create these when they provide genuine consistency.

### Layer 3 — Product components

Components representing Couple OS concepts.

Examples:

- CoupleHeader
- DateCard
- MovieDateCard
- MemoryCard
- QuickAction
- UpcomingDateCard

### Layer 4 — Screen composition

Screens compose components.

Screens should not contain duplicated implementations of reusable UI.

## Decision Rule

Before creating a component ask:

1. Does an OSS primitive already solve this?
2. Does an existing Couple OS component solve this?
3. Is this genuinely reusable?
4. Does extracting it reduce complexity?
5. Does extraction preserve readability?

If not, keep it local.

## Styling Rule

Use semantic design tokens.

Do not scatter arbitrary colors, spacing, radii, or typography values.

Prefer semantic names:

- background
- surface
- surfaceElevated
- border
- text
- textMuted
- accent
- success
- danger

## Product Identity Rule

OSS components must not dictate Couple OS visual identity.

Customize composition and tokens rather than fighting the component library
with excessive overrides.


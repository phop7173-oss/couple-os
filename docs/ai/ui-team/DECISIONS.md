# Couple OS — UI Architecture Decisions

## OSS-01B — OSS UI Foundation

**Status:** Accepted

### Decision

Use React Native Reusables as the primary OSS component source,
with NativeWind as the styling layer.

Use existing Reanimated for motion.

Use Expo visual primitives selectively.

### Rejected

@gluestack-ui/core@5.0.15

Reason:

The published package declares:

lib/esm/index.js

as its main/module/browser entry but the published artifact contains
lib/esm/index.jsx instead of the declared root index.js.

Do not patch node_modules to work around this.

Do not use a prerelease solely to bypass the issue.

### Not currently adopted

- UniWind
- NativeWind v5/react-native-css migration
- another animation framework
- another icon framework
- another full UI framework

These require a separate architecture decision.

## Scope

This decision applies to UI polish only.

It does not authorize:

- backend changes
- database changes
- navigation replacement
- state-management replacement
- product features
- roadmap work
- COUPLE-022


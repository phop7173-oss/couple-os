# Couple OS Dependencies

## Runtime

- Node.js: 24.19.0 verified
- pnpm: 11.22.0 verified

## Build / Language

- TypeScript: 6.0.3
- Vite: 8.2.1

## Testing

- Vitest: 4.1.11

## Source of Truth

Dependency versions must ultimately be taken from:

- package.json
- workspace package manifests
- pnpm-lock.yaml

This document records the verified engineering environment and important
compatibility decisions. It is not a replacement for the lockfile.

## Important Compatibility Rule

Do not assume that an API exists merely because it appears in documentation
for another version.

Before using a dependency API:

1. Check the installed version.
2. Check the installed package exports/API.
3. Check the project's existing usage.
4. Prefer the API actually supported by the installed version.

Example:

Vitest 4.1.11 in this project does not expose defineWorkspace from
vitest/config in the installed environment.

The project therefore uses vitest.probe.config.ts with defineConfig for
the root test configuration.

Do not restore the old defineWorkspace configuration without verifying the
installed Vitest API first.

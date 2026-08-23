# Couple OS Testing Contract

## Normal Test Command

pnpm test

## Full Verification

./automation/verify.sh

## Test Scope

Production tests are defined by:

vitest.probe.config.ts

The configuration includes:

- packages/*/test/**/*.test.ts
- apps/server/test/**/*.test.ts
- apps/mobile/src/**/*.test.ts
- apps/mobile/src/**/*.test.tsx

The configuration excludes:

- .checkpoints/**
- **/node_modules/**
- **/dist/**

## Test Layers

### Unit

Pure business/domain logic.

### Integration

Multiple application layers working together.

### API

HTTP/API behavior and validation.

### Realtime

Socket/realtime synchronization between users.

### Regression

A permanent test for an important discovered bug.

## Rule

Do not delete or weaken a test merely because it exposes a bug.

Fix the implementation or explicitly document why the expected behavior
changed.

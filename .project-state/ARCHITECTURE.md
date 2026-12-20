# Couple OS — Current Architecture

This file is persistent architecture memory.

## Authority

Architecture must be reconstructed from:

1. actual source code
2. tests
3. approved architecture plans
4. architecture decision records
5. completion reports

Never invent missing architecture.

## Canonical Orientation

Read:

- `docs/ARCHITECTURE-ORIENTATION.md`
- `docs/TECH-STACK.md`
- `docs/PLATFORM-STRATEGY.md`
- `docs/PRODUCT-FLOWS.md`

These define the high-level architecture and product boundaries.

Actual source code remains authoritative for what is currently implemented.

## Core Rules

- Do not silently change approved architecture.
- Architecture changes require an architecture decision record.
- Do not introduce speculative infrastructure.
- Prefer the simplest architecture satisfying the actual product.
- Couple OS is cross-platform.
- Domain/business logic must not depend on a specific client platform.
- Keep web, mobile, server, shared contracts and database boundaries explicit.
- Authentication must use the approved authentication boundary.
- Database access must use the approved persistence architecture.
- Realtime events must remain typed.
- Server authorization is authoritative.
- Couple-owned resources require an ACTIVE couple.
- Both partners have equal authority by default.
- Movie files remain local/direct-transfer where supported.
- Socket.IO is control/realtime/signaling, not movie-byte transport.
- Product scope must remain inside `docs/PRODUCT.md`.

    # Couple OS — Technology Stack

## Principle

Use the smallest mature technology set that satisfies the product.

Do not add infrastructure merely because the product may scale in the future.

---

# Client

## Web

- React
- TypeScript
- Vite
- React-compatible shared domain/contracts
- Browser APIs for supported local media capabilities

Purpose:

- primary desktop/laptop client
- browser-based testing
- cross-platform client
- future production web application

---

## Mobile

- Expo
- React Native
- Expo Router
- TypeScript

Native development builds are required when native modules are used.

Expo Go must not be treated as the universal runtime.

---

# Backend

- Node.js
- TypeScript
- Express

Responsibilities:

- authentication integration
- authorization
- couple management
- resource APIs
- realtime coordination
- signaling
- validation
- persistence integration

---

# Database

- PostgreSQL
- Prisma

PostgreSQL is the authoritative persistent database.

SQLite/PGlite/embedded PostgreSQL tooling may be used for development or tests
when explicitly configured, but production persistence must follow the approved
database architecture.

---

# Realtime

- Socket.IO
- typed shared event contracts

Socket.IO is for:

- events
- control messages
- state synchronization
- signaling

Socket.IO is not a movie-file transport.

---

# Media

Local media remains local to the client.

Current intended architecture:

- platform-specific local file APIs
- local media cache
- integrity verification
- WebRTC/DataChannel for direct transfer where supported
- platform-specific playback adapters

---

# Testing

Required layers:

1. TypeScript typecheck
2. ESLint
3. unit tests
4. integration tests
5. PostgreSQL tests
6. build verification
7. browser testing
8. real-device testing
9. cross-client testing
10. security testing

---

# Package Management

Repository package manager:

pnpm

Node requirement:

Node.js 22+

---

# Dependency Rule

Before adding a dependency:

1. confirm the capability is actually required
2. check whether existing dependencies already provide it
3. check platform compatibility
4. check maintenance quality
5. check bundle/runtime impact
6. add only when justified

Do not add dependencies to solve problems that should be fixed architecturally.

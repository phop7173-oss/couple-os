# Couple OS — Architecture Specification

## 1. Architecture

```text
                 Couple OS Mobile
                Expo / React Native
                       │
              HTTP + Socket.IO
                       │
                       ▼
                Fastify Backend
                       │
          ┌────────────┼────────────┐
          ▼            ▼            ▼
       Contracts    Realtime      Services
          │            │            │
          └────────────┴──────┬─────┘
                              ▼
                         Drizzle ORM
                              │
                              ▼
                     PostgreSQL
```

## 2. Repository

```text
apps/
├── mobile/
└── server/

packages/
├── shared/
├── contracts/
└── db/

docs/
automation/
orchestrator/
scripts/
tasks/
reports/
```

Do not introduce unnecessary packages.

Do not introduce microservices.

## 3. Mobile

Technology:

* Expo
* React Native
* TypeScript
* Expo Router where appropriate
* Socket.IO client

Responsibilities:

* presentation
* user interaction
* local UI state
* API communication
* realtime client state
* navigation

The mobile application must not become the authoritative source of shared relationship state.

## 4. Backend

Technology:

* Fastify
* TypeScript
* Socket.IO

Responsibilities:

* authentication
* authorization
* API endpoints
* business rules
* shared state coordination
* realtime events
* persistence coordination
* validation
* error handling

## 5. Database

Technology:

* PostgreSQL-compatible database
* Drizzle ORM

Responsibilities:

* persistent authoritative data
* migrations
* relational constraints
* durable relationship state

Never fake successful database operations.

## 6. Contracts

Contracts must define shared:

* HTTP request/response structures
* Socket.IO events
* runtime validation where required

Client and server must consume shared contracts where practical.

## 7. Authentication

Use managed authentication.

Do not create custom password authentication.

Authenticated identity enters the backend through a defined authentication adapter/boundary.

Provider-specific implementation must remain isolated from application business logic.

## 8. Authorization

Shared Couple OS resources require:

```text
authenticated user
+
resource membership
+
authorized operation
```

Authorization must be enforced server-side.

## 9. Realtime

Socket.IO provides realtime transport.

Realtime events should be:

* explicitly named
* contract-defined
* authenticated
* authorization-aware
* scoped to the correct couple/resource

Do not use realtime merely because it is available.

## 10. State Ownership

### Client

Owns:

* UI state
* temporary interaction state
* presentation state

### Server

Owns:

* authorization
* business rules
* authoritative shared state

### Database

Owns:

* durable state

### Socket.IO

Transports:

* state changes
* events
* synchronization signals

## 11. Media

MVP-1 uses user-authorized local media.

Movie storage/transcoding is deferred.

Do not introduce a media-processing infrastructure prematurely.

## 12. Security

Never hard-code:

* secrets
* passwords
* tokens
* database credentials
* private keys

Environment configuration must be used.

## 13. Architectural Evolution

Architecture may be changed when a real product requirement requires it.

Changes must:

1. be justified
2. preserve accepted functionality
3. update architecture documentation
4. update affected tasks
5. be verified

AI agents may not silently redesign the architecture.

## 14. Production Principle

The development architecture must provide a credible path to:

* production authentication
* production PostgreSQL
* scalable realtime communication
* secure couple isolation
* reliable mobile release
* observability
* backups
* CI/CD


# COUPLE-010 — Production Application Skeleton

## Identity

Task ID: COUPLE-010

Title: Production Application Skeleton

Category: FOUNDATION

Priority: P0

State: APPROVED_FOR_IMPLEMENTATION

---

# Objective

Create the smallest production-quality Couple OS application foundation based on the approved architecture.

The repository currently contains documentation and AI orchestration tooling but no application source code.

This task establishes the runnable application foundation.

It must NOT implement the complete Couple OS product.

---

# Approved Architecture

The implementation must follow:

- TypeScript
- pnpm workspace monorepo
- Expo + React Native mobile application
- Fastify backend
- Socket.IO realtime foundation
- PostgreSQL-compatible database architecture
- Drizzle ORM
- Zod validation
- Vitest testing

Additional approved constraints:

- managed authentication is preferred over custom authentication
- Docker is NOT a mandatory development prerequisite
- Movie Date synchronization is the first major product milestone
- MVP-1 uses user-authorized local media
- movie storage/transcoding is deferred
- avoid premature AI relationship features
- avoid premature advertising
- avoid premature subscriptions
- avoid premature recommendation systems

---

# Primary Outcome

A developer must be able to clone the repository and run the application foundation successfully.

The foundation must provide:

1. Mobile application
2. Backend application
3. Shared TypeScript package
4. API contracts
5. Database package/foundation
6. Realtime package/foundation
7. Automated tests
8. Type checking
9. Linting
10. Health endpoint
11. Development documentation

---

# Required Repository Structure

Create an appropriate structure based on:

apps/
  mobile/
  server/

packages/
  shared/
  contracts/
  db/

docs/

Do not create unnecessary packages.

Do not introduce microservices.

Do not create infrastructure that is not required for this foundation.

---

# Mobile Requirements

Create a minimal Expo/React Native application.

It must:

- start successfully
- render a Couple OS application shell
- have a clean mobile-first layout
- display a clear application identity
- have no fake production functionality
- avoid placeholder-heavy UI
- be structured for future authentication and Movie Date screens

The UI does not need to be visually complete.

Do not implement the Movie Date UI yet.

---

# Backend Requirements

Create a Fastify server.

It must:

- start successfully
- expose a health endpoint
- have structured configuration
- support environment variables
- have a clean route structure
- have error handling
- have request validation architecture
- be ready for future authentication
- be ready for Socket.IO integration

The health endpoint should clearly report application health.

Do not create fake database success responses.

If database connectivity is not configured locally, document the exact state honestly.

---

# Realtime Requirements

Establish the Socket.IO integration foundation.

It must:

- initialize correctly
- have a clear event architecture
- define a place for authenticated room handling
- define shared event contracts
- not implement Movie Date synchronization yet
- not implement chat yet
- not implement reactions yet

The architecture should make future Movie Date rooms straightforward to implement.

---

# Database Requirements

Establish the Drizzle database package.

Create the minimum foundation required for future PostgreSQL use.

Do not build the complete product schema yet.

Do not create unnecessary tables.

The database layer must have:

- configuration
- schema location
- migration strategy
- environment configuration
- connection handling
- documentation

If PostgreSQL is unavailable in the current environment, the implementation must not fake successful database operations.

Document how PostgreSQL should be provided for development.

---

# Shared Package

Create shared types/utilities that are genuinely useful across applications.

Use Zod where runtime validation is required.

Avoid putting application business logic into the shared package prematurely.

---

# Contracts

Create the foundation for:

- HTTP API contracts
- Socket.IO event contracts

The contract system must make it difficult for client and server event types to silently diverge.

Do not build the complete API.

---

# Authentication

Do NOT implement a custom authentication system in this task.

Instead:

- establish the integration boundary
- document the chosen managed-auth approach
- define where authenticated user identity will enter the backend
- ensure future couple authorization can be implemented without architectural rewrites

No passwords should be stored.

No fake login system should be created.

---

# Testing

Establish automated testing.

At minimum:

- shared package tests
- backend tests
- health endpoint test
- basic Socket.IO initialization test
- type checking
- linting

Tests must actually execute.

Do not create tests that only assert trivial constants.

---

# Development Commands

Provide working commands for:

install:

pnpm install

development:

pnpm dev

test:

pnpm test

lint:

pnpm lint

typecheck:

pnpm typecheck

build:

pnpm build

health:

document the correct command or endpoint verification method.

The exact command names may be adjusted if technically necessary, but documentation must remain accurate.

---

# Environment

Create:

.env.example

Never commit:

.env

Never hard-code:

- database credentials
- authentication secrets
- API keys
- private tokens

---

# Quality Requirements

The implementation must:

- use strict TypeScript
- avoid unnecessary dependencies
- avoid dead code
- avoid fake functionality
- avoid duplicated types
- avoid excessive abstraction
- use clear naming
- use maintainable project structure
- preserve the approved architecture

---

# Scope Protection

DO NOT implement:

- Movie Date
- movie playback
- playback synchronization
- movie upload
- movie download
- chat
- reactions
- character animations
- date planner
- relationship intelligence
- shopping recommendations
- advertisements
- subscriptions
- payments
- social feed
- AI relationship assistant

Those will be separate tasks.

---

# Verification

Before reporting completion, the coding agent must execute appropriate verification.

At minimum:

1. install dependencies
2. run type checking
3. run lint
4. run tests
5. run production build
6. start backend
7. verify health endpoint
8. start mobile application if environment permits
9. inspect git diff
10. verify no secrets were added

If a verification step cannot run because of the environment, report:

ENVIRONMENT BLOCKED

instead of claiming success.

---

# Git Rules

The agent may modify application source code.

The agent may create required project files.

The agent must NOT:

- commit unrelated changes
- push to GitHub
- rewrite product requirements
- delete existing product documentation
- modify orchestrator policy
- weaken security policy
- bypass tests
- hide failures

---

# Final Report

The final report must contain:

## Implemented

What was actually built.

## Files Changed

Relevant files.

## Verification

Every command executed and result.

## Environment Blockers

Anything that could not be verified.

## Architecture Deviations

Any deviation from the approved architecture.

## Known Limitations

Remaining limitations.

## Next Recommended Task

The smallest logical next development task.

## AI VERIFIED

Things verified by the agent.

## HUMAN ACCEPTED

Must remain empty until the Product Owner manually tests the application.

---

# Definition of Done

COUPLE-010 is complete only when:

- repository has a working application structure
- mobile application launches or its environment limitation is documented
- backend launches
- health endpoint works
- TypeScript passes
- lint passes
- tests pass
- build passes
- realtime foundation exists
- database foundation exists
- documentation is accurate
- no secrets are committed
- no out-of-scope product features were implemented

The final result must be a real engineering foundation, not a collection of generated placeholder files.


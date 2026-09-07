# Couple OS — Architecture Orientation

## Purpose

This document defines the engineering orientation for Couple OS.

It is a durable reference for human developers and AI agents.

The goal is to keep the product coherent while allowing multiple client
platforms, future growth, strong privacy, and maintainable development.

---

# 1. Product Architecture

Couple OS is a cross-platform relationship experience platform.

It is not an Android-only application.

The same product model must work across supported clients:

- Web
- Android
- iOS/iPadOS
- desktop/native clients where introduced later

The device is never the business role.

Both partners are equal participants.

---

# 2. Core Product Boundary

The fundamental authorization boundary is:

Account
→ Active Couple
→ Couple-owned resource

Couple-owned resources include:

- Dashboard data
- Dates
- Movie Dates
- Memories
- future shared resources

A resource ID alone must never grant access.

The server is authoritative for authorization.

---

# 3. Client Architecture

Each client is an independent Couple OS client.

A client may be:

- Web
- Android
- iOS/iPadOS
- future native/desktop client

Clients share:

- product rules
- domain concepts
- typed contracts
- API contracts
- realtime event contracts
- authorization assumptions
- state models

Clients may differ internally in:

- local storage
- media APIs
- playback implementation
- file APIs
- native capabilities
- platform UI

Platform-specific implementation must remain behind clear boundaries.

---

# 4. Server Architecture

The server owns:

- authentication integration
- authorization
- couple membership
- couple resource access
- authoritative shared state
- realtime coordination
- signaling
- metadata
- persistence

The server must not become the default storage system for private movie files.

---

# 5. Shared Contracts

Shared contracts should define:

- API request/response types
- realtime event types
- resource identifiers
- Movie Date state
- media identity
- readiness state
- transfer state
- playback state
- authorization-relevant domain states

The shared contract must not depend on Android, iOS, browser, or native player objects.

---

# 6. Movie Date Architecture

One Movie Date contains exactly one fixed movie.

Each partner independently has local media state.

Example:

Partner A:
local media = PRESENT
readiness = READY

Partner B:
local media = ABSENT
acquisition = IDLE
readiness = NOT_READY

Partner B may acquire the same fixed movie.

After successful integrity verification:

local media = PRESENT
readiness = READY

The product does not assign permanent sender/receiver roles.

---

# 7. Media Boundary

Movie files remain local whenever possible.

The control plane must never transport movie bytes.

Control/realtime systems coordinate:

- authorization
- capability negotiation
- signaling
- transfer metadata
- progress
- cancellation
- completion
- verification
- readiness

Direct media transfer uses an appropriate platform-supported mechanism.

WebRTC/DataChannel is the current intended direct-transfer architecture where supported.

Platform capability limitations must be explicit.

---

# 8. Playback Boundary

Shared playback state is a domain concept.

It must not contain platform-specific player objects.

Conceptually:

Shared playback state
→ local platform player

Therefore:

Web player
Android player
iOS player
future player

may differ internally while preserving the same shared playback contract.

---

# 9. State Authority

Server-authoritative state includes:

- couple membership
- couple authorization
- Movie Date identity
- fixed movie identity
- shared readiness
- session state
- synchronized playback state
- important realtime events

Local state includes:

- local media existence
- local media cache
- acquisition progress
- local player state
- temporary transfer state

Never confuse local capability/state with shared authoritative state.

---

# 10. Security

Never trust the client.

Every protected operation must verify:

authentication
→ active couple membership
→ resource ownership
→ operation authorization
→ validated input

Security requirements include:

- IDOR resistance
- resource isolation
- input validation
- privacy-preserving errors
- replay/idempotency protection
- concurrency protection
- bounded resource usage
- secure realtime authorization
- media integrity verification

---

# 11. UX Architecture

Every important state needs an intentional UX.

Required states include:

- loading
- empty
- unavailable
- pending
- ready
- acquiring
- verifying
- failed
- reconnecting
- offline
- completed

Errors must explain what the user can do next.

Do not expose internal implementation details as user-facing product concepts.

---

# 12. Engineering Principle

Prefer:

simple
+ explicit
+ testable
+ secure
+ scalable enough
+ platform-neutral

Avoid:

speculative infrastructure
+ unnecessary abstractions
+ platform-specific business logic
+ duplicated domain rules
+ feature-driven architecture drift

---

# 13. Architecture Rule

Cross-platform support is a permanent architectural constraint.

It is not a future refactor.

Every new feature must answer:

1. What is the shared product/domain model?
2. What is server-authoritative?
3. What is local?
4. What is platform-specific?
5. What is shared between clients?
6. What happens when a platform lacks a capability?
7. How is the behavior tested across clients?

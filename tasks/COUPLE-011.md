# COUPLE-011 — Managed Authentication & PostgreSQL Integration

## Objective

Replace the development identity seam with managed authentication and verify persistent Movie Date readiness against PostgreSQL.

## Scope

- Integrate the selected managed authentication provider.
- Remove development identity as a production authentication mechanism.
- Establish authenticated user identity in Fastify.
- Enforce authenticated couple/movie-date membership.
- Configure PostgreSQL runtime connection.
- Verify Drizzle migrations.
- Verify Movie Date persistence across server restart.
- Preserve existing readiness and realtime behavior.
- Add authentication and persistence tests.

## Out of Scope

- Chat
- Reactions
- Movie playback
- Recommendations
- Subscriptions
- Payments
- AI relationship features

## Verification

- typecheck
- lint
- tests
- build
- live PostgreSQL verification
- authenticated API requests
- unauthorized request rejection
- couple membership authorization
- readiness persistence across restart
- realtime readiness synchronization
- git diff/security/scope review

## HUMAN ACCEPTED

(empty)

# Couple OS — Testing Strategy

## 1. Testing Layers

```text
Unit
 ↓
Integration
 ↓
API
 ↓
Realtime
 ↓
Database
 ↓
Build
 ↓
Live verification
 ↓
Manual application testing
```

## 2. Unit Tests

Test:

* business rules
* validation
* shared utilities
* state transitions
* authorization rules

Tests must test behavior, not merely constants.

## 3. API Tests

Test:

* authentication
* authorization
* valid requests
* invalid requests
* unauthorized requests
* forbidden membership
* error responses

## 4. Database Tests

Test:

* schema behavior
* persistence
* migrations
* relationships
* constraints
* restart persistence where relevant

## 5. Realtime Tests

Test:

* connection
* authentication
* room access
* event contracts
* event delivery
* synchronization
* unauthorized access

## 6. Movie Date Testing

At minimum:

```text
Create
 ↓
Join
 ↓
Partner A ready
 ↓
Partner B ready
 ↓
Both receive READY
 ↓
Start permitted
```

Also:

```text
Unauthorized user
 ↓
Rejected
```

And:

```text
Server restart
 ↓
Persistent readiness/state remains correct
```

## 7. Manual UI Testing

Each user-facing task must have a manual acceptance procedure.

Example:

```text
Open app
 ↓
Dashboard
 ↓
Cinema
 ↓
Create Movie Date
 ↓
Enter information
 ↓
Create
 ↓
Second user joins
 ↓
Verify shared state
```

## 8. Regression Testing

Before accepting a new task, ensure previously accepted major features still work.

## 9. Security Testing

Check:

* authentication
* authorization
* resource isolation
* secrets
* environment configuration
* unsafe client trust
* unintended data exposure

## 10. Performance Testing

Later production phase:

* API latency
* realtime latency
* database performance
* mobile rendering
* startup time
* memory usage
* network resilience

## 11. Release Testing

Before production:

```text
Automated tests
+
Build
+
Database migration test
+
Authentication test
+
Authorization test
+
Realtime test
+
Mobile release test
+
Manual end-to-end test
+
Security review
```

## 12. Current Baseline

The current repository has already demonstrated:

* typecheck passing
* lint passing
* build passing
* 111 tests passing
* 4 PostgreSQL tests skipped in the ordinary test run
* live PostgreSQL verification previously completed for COUPLE-011

Skipped tests must not be treated as equivalent to passing tests unless their required environment is separately verified.

## 13. Testing Principle

A green automated suite does not mean the product is finished.

The final gate remains:

> **Product Owner opens the real application and tests the feature.**


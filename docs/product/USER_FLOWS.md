# Couple OS — User Flows

## 1. Application Entry

```text
Open Couple OS
      ↓
Authentication
      ↓
Authenticated user
      ↓
Couple relationship loaded
      ↓
Dashboard
```

The Dashboard is the normal product entry point.

The application must not open directly into Movie Date once the real application shell exists.

## 2. Dashboard

```text
Dashboard
   ├── Couple information
   ├── Upcoming dates
   ├── Pending activities
   ├── Memories
   └── Quick Actions
```

Quick actions may lead to:

* Create Date
* Cinema
* Memories
* Couple

## 3. Cinema Flow

```text
Dashboard
   ↓
Cinema
   ↓
Movie Date
   ├── Create Movie Date
   └── Join Movie Date
```

## 4. Create Movie Date

```text
Cinema
   ↓
Create Movie Date
   ↓
Enter movie/date information
   ↓
Create
   ↓
Movie Date created
   ↓
Invite/connect partner
   ↓
Movie Date room
```

The exact required fields must be defined in the corresponding implementation task.

## 5. Join Movie Date

```text
Cinema
   ↓
Join Movie Date
   ↓
Authorized user
   ↓
Movie Date membership verification
   ↓
Movie Date room
```

Users must not be able to enter another couple's private Movie Date.

## 6. Readiness

```text
Movie Date room
       ↓
Partner A → Ready
Partner B → Ready
       ↓
Both Ready
       ↓
Start allowed
```

If either partner is not ready:

```text
Start
  ↓
BLOCKED
```

## 7. Future Movie Experience

```text
Movie Date room
      ↓
Both partners ready
      ↓
Start
      ↓
Shared playback
      ↓
Realtime synchronization
      ↓
Chat / reactions
      ↓
End session
      ↓
Optional memory
```

## 8. Dates

```text
Dashboard
   ↓
Dates
   ↓
Date list
   ├── Upcoming
   ├── Pending
   └── Completed
        ↓
Date details
        ↓
Edit / manage / experience
```

## 9. Memories

```text
Dashboard
   ↓
Memories
   ↓
Memory timeline
   ↓
Open memory
   ↓
View shared content
```

## 10. Couple

```text
Dashboard
   ↓
Couple
   ↓
Couple profile
   ├── Partner
   ├── Relationship information
   └── Customization
```

## 11. Security Flow

Every protected shared-resource operation follows:

```text
Request
   ↓
Authentication
   ↓
Authenticated user identity
   ↓
Resource membership
   ↓
Authorization
   ↓
Operation
```

Never:

```text
Client supplied ID
      ↓
Trust ID
      ↓
Access resource
```

## 12. Manual Testing Principle

Each completed product task must provide a concrete manual flow that the Product Owner can execute from the actual application.

The flow must be short, deterministic, and observable.


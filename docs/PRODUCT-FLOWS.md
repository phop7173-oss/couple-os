# Couple OS — Canonical Product Flows

## 1. Account

User
→ create account
→ authenticate
→ enter Couple OS

---

# 2. Couple Connection

User A
→ create/invite partner
→ User B receives invitation
→ User B accepts
→ membership becomes ACTIVE
→ shared couple space becomes accessible

Before ACTIVE:

- no shared Dates
- no Movie Dates
- no Memories
- no couple-owned resources

Both partners have equal authority after activation.

---

# 3. Shared Space

ACTIVE COUPLE

→ Dashboard
→ Dates
→ Cinema / Movie Dates
→ Memories

All shared resources are authorized through the active couple.

---

# 4. Date

Partner proposes/creates date
→ date is persisted
→ partner sees it
→ date can be planned
→ date status changes
→ completed date becomes relationship history

---

# 5. Movie Date

Create:

- name
- exactly one fixed movie
- scheduled date/time

Then:

Movie Date created
→ appears in couple space
→ both partners can open it
→ each client checks local media
→ acquire if necessary
→ verify
→ local readiness
→ shared readiness
→ session start
→ synchronized playback
→ communication/reactions
→ completion

---

# 6. Local Media

For the fixed movie:

PRESENT
→ verify identity
→ READY

ABSENT
→ GET / ACQUIRE
→ progress
→ verification
→ local promotion
→ READY

FAILED
→ explain failure
→ allow retry/correct action

---

# 7. Shared Playback

Both clients enter session
→ server provides authoritative playback state

Actions:

play
pause
seek
join
leave
reconnect

Client applies shared state
→ local player

Local native player events must not create feedback loops.

---

# 8. Reconnection

Disconnect
→ local UI indicates reconnecting
→ realtime reconnects
→ latest authoritative state restored
→ local client reconciles
→ user continues without unnecessary interruption

---

# 9. Memory

Completed meaningful experience
→ eligible for memory creation
→ couple can preserve the experience
→ memory becomes part of private couple history

---

# 10. Privacy Boundary

Every shared operation follows:

Authenticated user
→ ACTIVE couple
→ authorized resource
→ authorized operation

Never:

user
→ resource ID
→ automatic access

---

# 11. Error Principle

Every error must answer:

What happened?

What is affected?

Can I retry?

What should I do next?

Do not expose:

- stack traces
- internal database details
- filesystem paths
- internal implementation names
- security-sensitive information

---

# 12. Product Completion

A feature is not complete because:

- code compiles
- tests pass
- UI renders

A product feature is complete when:

engineering verification passes
+
critical user journey works
+
cross-client behavior works where applicable
+
security boundary works
+
human acceptance passes

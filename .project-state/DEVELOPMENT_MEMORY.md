# Couple OS — Persistent Development Memory

## Purpose

This file is the persistent development-memory/source-of-truth supplement for
Couple OS.

It exists so future AI workers, orchestration agents, developers, and the
Product Owner can recognize the established development workflow, project
state model, task discipline, correction process, and important decisions
without relying on conversational memory.

This file describes DEVELOPMENT PROCESS and LONG-LIVED CONTEXT.

The generated `.project-state/CURRENT.md` remains the authoritative LIVE STATE
snapshot and must not be replaced by this document.

---

# 1. PROJECT IDENTITY

Couple OS is a broader couples product.

Movie Date is an MVP/product area inside Couple OS.

Movie Date is NOT the entire Couple OS product.

Development is incremental and task-driven.

The application must be extended from the existing accepted foundation rather
than repeatedly rebuilt from zero.

---

# 2. DEVELOPMENT SOURCE OF TRUTH

Development decisions must be grounded in repository material first.

Primary sources include:

- `AGENTS.md`
- `docs/PRODUCT.md`
- `docs/ai/TASK_CONTRACT.md`
- `docs/ai/TEAM.md`
- `docs/ai/WORKFLOW.md`
- `.project-state/CURRENT.md`
- `.project-state/PROGRESS.md`
- task files under `tasks/`
- implementation
- tests
- verification reports
- save points
- documented decisions
- real-device testing evidence

Repository Markdown is the durable project memory.

Chat conversation is supporting context, not the canonical implementation
state.

---

# 3. DEVELOPMENT LOOP

The established development loop is:

Product requirements
        ↓
Task contract
        ↓
Repository/rules review
        ↓
Implementation
        ↓
Automated verification
        ↓
Checkpoint/save point
        ↓
AI verification
        ↓
Human acceptance
        ↓
Next task

The loop must remain sequential.

A future task must not be started merely because its task file exists.

---

# 4. TASK DISCIPLINE

`tasks/COUPLE-XXX.md` is the authoritative task contract format.

Each implementation task must have:

- identity
- objective
- user problem
- product context
- scope
- out-of-scope boundaries
- acceptance criteria
- technical context
- dependencies
- risks
- implementation requirements
- verification plan
- human acceptance
- handoff
- final status

Implementation must remain inside the task boundary.

Do not silently expand scope.

Do not implement future numbered tasks.

Do not change roadmap ordering during implementation.

Do not introduce unrelated architecture changes.

Do not upgrade dependencies unnecessarily.

---

# 5. ARCHITECTURE DISCIPLINE

Existing working architecture is preserved unless a verified requirement
requires a change.

Do not:

- rebuild the application
- replace working backend architecture
- replace navigation architecture unnecessarily
- introduce a new state-management architecture unnecessarily
- invent a second persistence mechanism
- create fake persistence
- bypass existing authentication/couple authorization
- duplicate existing API abstractions
- introduce unrelated dependencies

Prefer the smallest responsible change.

---

# 6. EVIDENCE HIERARCHY

When diagnosing a problem, prefer evidence in this order:

1. Actual runtime behavior
2. Automated test failure
3. Backend/API/database evidence
4. Existing implementation
5. Verification reports
6. Task requirements
7. Repository documentation
8. Assumptions

Do not diagnose from UI appearance alone when the underlying state can be
traced.

For state/persistence problems trace:

UI
→ API
→ backend
→ database/state
→ navigation/reload
→ UI

Do not hide persistence bugs with local UI state.

---

# 7. VERIFICATION FAILURE PROTOCOL

When verification fails:

1. Record the exact failure.
2. Determine the cause.
3. Classify the cause as exactly one of:

   - IMPLEMENTATION
   - ENVIRONMENT
   - REQUIREMENT AMBIGUITY
   - INFRASTRUCTURE

4. Identify the smallest responsible component.
5. Assign follow-up work only for that cause.
6. Fix only after the cause is understood.
7. Rerun the relevant verification.
8. Continue only after the required gate passes.

Never blindly retry commands until they happen to pass.

Never suppress warnings or errors without determining their origin.

---

# 8. AI VERIFICATION VS HUMAN ACCEPTANCE

AI verification and human acceptance are different states.

AI VERIFIED means:

- implementation exists
- required automated verification passed
- evidence was recorded
- the task is ready for human testing/acceptance

AI VERIFIED does NOT mean the Product Owner has accepted the feature.

HUMAN ACCEPTED must never be inferred from automated tests.

Real-device testing is particularly important for mobile UX, navigation,
network behavior, persistence perception, and interaction problems.

---

# 9. CURRENT STATE RULE

`.project-state/CURRENT.md` is the generated live state snapshot.

It may contain:

- current task
- task matrix
- repository HEAD
- progress
- verification state
- evidence
- workflow state

If `CURRENT.md` contradicts a task file, do not automatically advance the
roadmap.

Investigate and reconcile the state according to repository workflow rules.

A state contradiction is a workflow-control problem, not permission to start
the next task.

---

# 10. HUMAN TESTING LOOP

After an implementation reaches AI VERIFIED:

1. Start the application.
2. Test the actual mobile flow.
3. Test both partner roles where applicable.
4. Test navigation away and back.
5. Test reload/reconnect where applicable.
6. Test invalid input.
7. Test empty states.
8. Test loading/error/success states.
9. Record exact observed behavior.
10. Convert confirmed defects into bounded correction work.
11. Re-verify after correction.

Screenshots and real-device behavior are valid engineering evidence.

---

# 11. UX PRINCIPLE

A user must not need to understand the implementation to use the product.

Every meaningful state should communicate:

STATUS
+
SHORT EXPLANATION
+
NEXT ACTION

Do not make users infer state from:

- colors alone
- hidden navigation
- unexplained icons
- missing IDs
- backend terminology
- temporary screen state

Empty states must answer:

- What is missing?
- Why does it matter?
- What should I do next?

Errors must be actionable and placed near the relevant field/action.

---

# 12. MOBILE UX PRINCIPLE

Couple OS is tested on real phones.

Mobile UI must therefore be evaluated for:

- touch targets
- spacing
- keyboard behavior
- scrolling
- navigation
- loading
- disabled states
- validation
- persistence perception
- network failure
- reconnect behavior
- orientation/layout
- readable hierarchy

A screen being technically functional does not automatically mean the layer
is usable.

---

# 13. CURRENT MOVIE DATE DEVELOPMENT CONTEXT

Movie Date currently includes completed/available work associated with:

- COUPLE-020 — Product Movie Date Creation
- COUPLE-021 — Movie Date Room

The current development process has exposed important real-device UX issues.

Known areas requiring careful verification/correction include:

- shared dashboard visibility
- couple connection clarity
- date creation input/validation
- Movie Date persistence
- Movie Date ID discoverability
- join flow
- Movie Date state communication
- loading/error/success states
- touch/gesture warnings

These must be diagnosed against actual implementation and backend state.

Do not assume the cause.

---

# 14. COUPLE-020 CORRECTION MODE

`tasks/COUPLE-020-UX-UI-POLISH.md` is a correction/polish task.

Its scope is ONLY already-completed/available layers.

It must not become permission to:

- start COUPLE-022
- implement future playback
- implement future chat
- implement future reactions
- redesign unfinished areas
- replace architecture
- reorder roadmap tasks
- create unrelated product features

Its purpose is to make existing completed layers:

- clearer
- smoother
- easier to use
- better validated
- more understandable
- more reliable on real devices

---

# 15. MOVIE DATE USER FLOW

The intended understandable flow is:

Partner A
→ Create Movie Date
→ Receive Movie Date ID
→ See Movie Date ID clearly
→ Share ID with Partner B

Partner B
→ Open Movie Date
→ Enter Movie Date ID
→ Join
→ See the same persisted Movie Date

Do not invent a separate invitation system unless explicitly added to a future
task.

The Movie Date ID must not be something the user has to discover through
developer tools.

---

# 16. PERSISTENCE PRINCIPLE

A persisted Movie Date must survive:

- leaving the screen
- returning to the relevant flow
- navigation
- application reload where the product contract requires persistence

When something appears to disappear, investigate:

UI state
→ route parameters
→ API request
→ backend authorization
→ persistence layer
→ database
→ retrieval endpoint
→ reconstruction
→ rendering

Do not simply keep an object in local component state to hide a persistence
failure.

---

# 17. NETWORK / PHONE TESTING PRINCIPLE

Development phone testing may use the local development backend over LAN.

Example development target:

`http://192.168.100.168:8080`

The server must bind appropriately for LAN testing.

Health should be verified independently before diagnosing mobile behavior:

`/health`

A phone failure must be classified before changing application code.

Possible causes include:

- application
- API
- backend
- database
- LAN
- server binding
- Expo/React Native
- development tooling

Do not confuse an environment failure with an application failure.

---

# 18. TOUCH WARNING PRINCIPLE

Warnings such as:

- "Ended a touch event which was not counted"
- "Cannot record touch end without a touch start"

must not be blindly suppressed.

First determine whether they originate from:

- application touch handling
- gesture handling
- navigation
- modal/overlay
- button implementation
- React Native
- Expo
- test instrumentation
- development tooling

Only fix application code when evidence shows the application is responsible.

If confirmed to be tooling-only, document the finding.

---

# 19. REAL-DEVICE UX EVIDENCE

When screenshots expose a usability problem, treat them as evidence.

Examples:

- user cannot tell whether couple connection exists
- user cannot find Movie Date ID
- join screen requests information that the UI never provides
- date input feels like raw timestamp entry
- dashboard does not expose existing shared information
- navigation makes persisted content appear temporary

The correct response is:

OBSERVE
→ TRACE
→ CLASSIFY
→ FIX
→ VERIFY

not:

ASSUME
→ REDESIGN EVERYTHING

---

# 20. DEVELOPMENT AUTOMATION

The repository contains automation for controlled task execution.

Important principle:

The automation is responsible for enforcing development discipline, not
for deciding product requirements.

The task runner may:

- load the task
- invoke the implementation agent
- run verification
- create a checkpoint
- mark AI verification

The task runner must not:

- commit when commits are prohibited
- push
- deploy
- start future tasks
- silently change product requirements

When a correction task is not part of the normal numbered chain, execute it
explicitly as a bounded correction task rather than modifying the roadmap chain
just to make it runnable.

---

# 21. FROZEN WORKFLOW MODE

When the Product Owner explicitly declares:

COUPLE OS — FROZEN CORRECTION MODE

the following become absolute constraints until the freeze is lifted:

- do not start the next numbered task
- do not commit
- do not reset
- do not stash
- do not discard worktree changes
- do not mark human acceptance
- do not reorder roadmap
- do not create unrelated tasks
- do not implement future features
- do not replace architecture unnecessarily

The objective during a freeze is diagnosis, bounded correction, verification,
and stopping.

---

# 22. CURRENT KNOWN WORKFLOW STATE

At the time this memory was established:

- repository: `couple-os`
- local working directory: `~/couple-os`
- active development branch: `feature/couple-011-auth-postgres`
- COUPLE-020: AI VERIFIED, human acceptance pending
- COUPLE-021: AI VERIFIED, human acceptance pending
- COUPLE-022: must not be started while the correction workflow is frozen
- `tasks/COUPLE-020-UX-UI-POLISH.md`: active correction/polish contract
- real-device testing exposed UX and state/persistence problems requiring
  diagnosis and correction
- current worktree contains uncommitted implementation/correction changes
- these changes must be preserved

This section describes the known workflow context and must be updated when
the actual repository state changes.

Do not treat this section as a substitute for `.project-state/CURRENT.md`.

---

# 23. REQUIRED BEHAVIOR FOR FUTURE AI WORKERS

Before acting:

1. Read `AGENTS.md`.
2. Read relevant product/architecture/workflow documentation.
3. Read `.project-state/CURRENT.md`.
4. Read this file.
5. Read the active task completely.
6. Inspect existing implementation.
7. Inspect existing tests.
8. Inspect previous evidence/save points.
9. Determine the smallest responsible change.
10. Confirm dependencies and scope.

Then:

- implement only the approved task
- preserve existing functionality
- verify
- record evidence
- stop at the appropriate gate

Never rely on conversational memory when repository evidence exists.

---

# 24. PRINCIPLE OF CONTINUITY

Couple OS development is a continuous engineering process.

The repository should allow a new AI worker to understand:

WHAT EXISTS
WHAT WAS VERIFIED
WHAT IS CURRENT
WHAT IS BEING CORRECTED
WHAT MUST NOT START
WHY A DECISION WAS MADE
WHAT EVIDENCE SUPPORTS IT
WHAT THE NEXT VALID ACTION IS

without reconstructing the entire history from chat.

The repository is therefore both:

- the codebase
- the durable engineering memory

---

# END

## Movie Date Persistent Memory

The complete Movie Date architecture, task sequence, privacy boundary,
COUPLE-020 through COUPLE-026 development model, COUPLE-022 accepted behavior,
and COUPLE-023 synchronization requirements are permanently documented in:

`docs/ai/MOVIE_DATE_MEMORY.md`

All future Movie Date work must read that file before implementation.

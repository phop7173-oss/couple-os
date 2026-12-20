# COUPLE-020 — Completed-Layer UX/UI Polish and Phone-Test Corrections

## Mode

CORRECTION + POLISH ONLY.

This task exists because real-device phone testing exposed usability,
functional-state, validation, and interaction problems in already-available
Couple OS layers.

Do NOT treat this task as permission to expand the product roadmap.

---

# PRIMARY OBJECTIVE

Make the currently completed Couple OS mobile experience:

- clear
- easy to understand
- easy to operate
- visually clean
- consistent
- mobile-friendly
- resistant to invalid input
- explicit about system state
- safe against confusing navigation/state loss

Use the supplied phone screenshots as UX evidence.

Use the existing product documentation, roadmap, task contracts,
team workflow, project state, and architecture as the source of truth.

---

# HARD SCOPE BOUNDARY

ONLY modify already-completed/available layers.

Before changing anything, determine completion status from:

- AGENTS.md
- docs/PRODUCT.md
- docs/ai/TASK_CONTRACT.md
- docs/ai/TEAM.md
- docs/ai/WORKFLOW.md
- .project-state/CURRENT.md
- .project-state/PROGRESS.md
- the applicable COUPLE task files
- existing implementation/evidence

DO NOT assume a layer is complete merely because a screen exists.

DO NOT implement future roadmap features.

DO NOT redesign unfinished placeholder/future sections.

DO NOT change the roadmap ordering.

DO NOT create unrelated tasks.

DO NOT start the next numbered implementation task.

DO NOT replace working backend architecture merely to improve UI.

DO NOT introduce a new state-management architecture.

DO NOT introduce a new navigation architecture.

DO NOT replace the existing design system unless absolutely required.

---

# COMPLETED-LAYER UX CORRECTIONS

## 1. HOME / SHARED DASHBOARD

The Home screen must communicate the user's current shared-space state.

When completed data exists, display it instead of presenting an empty/placeholder
experience.

Organize existing information into a clean hierarchy:

1. Couple/shared-space state
2. Upcoming Date
3. Active Movie Date
4. Primary actions
5. Secondary information

Do not add future features.

Do not invent data.

If no data exists, provide an actionable empty state.

Every empty state must answer:

- What is missing?
- Why does it matter?
- What should I do next?

---

# 2. COUPLE CONNECTION

The user must never have to guess whether the couple is connected.

Clearly distinguish:

CONNECTED
- partner identity
- shared couple state
- available shared actions

NOT CONNECTED
- explain what is missing
- provide the correct next action
- explain what happens after connecting

Do not expose implementation details unnecessarily.

Use friendly, short instructions.

Avoid technical language such as "resolved by the server" in primary user-facing
instructions unless it is actually useful.

---

# 3. DATES

Improve the existing Date creation flow.

The current phone test shows that the date/time field feels like manually typing
a raw timestamp.

Use the existing mobile stack to provide a proper date/time selection experience
where practical.

Requirements:

- prevent impossible dates
- prevent invalid month/day values
- prevent malformed timestamps
- validate before submission
- preserve existing working date creation
- show errors beside the relevant field
- remove errors after correction
- use clear labels
- show a useful date/time preview
- maintain the existing backend/API contract unless a verified bug requires
  a compatible correction

Never accept values such as:

2028-60-70

---

# 4. MOVIE DATE

The current phone test exposed a major UX/state problem.

A Movie Date must not appear to be temporary merely because the user navigates
away from the screen.

Verify the existing persistence flow from:

UI
→ API
→ database/state
→ reload/navigation
→ same Movie Date

The object must remain available according to the existing product contract.

## Creation flow

After creation, clearly show:

Movie Date created

Movie Date ID:
<existing ID>

Next:
Share this ID with your partner.

Do not force the user to discover the ID elsewhere.

Provide the existing appropriate copy/share interaction if supported by the
current architecture.

## Join flow

The user currently sees:

"Join a shared Movie Date"

but has no obvious way to obtain the ID.

Fix the UX.

The flow must be understandable:

Partner A:
1. Create Movie Date
2. See Movie Date ID
3. Share ID with Partner B

Partner B:
1. Open Movie Date
2. Enter Movie Date ID
3. Join
4. See the same shared Movie Date

Do not invent a separate invitation system.

Do not add authentication infrastructure.

Do not implement future synchronized playback/chat/reactions unless those
features are already completed according to the roadmap.

---

# 5. MOVIE DATE STATE

The Movie Date screen must clearly communicate:

- no couple
- couple connected
- Movie Date created
- waiting for partner
- partner joined
- current user's readiness
- partner readiness
- available next action

Never make state depend on the user guessing from colors alone.

Use:

status label
+
short explanation
+
next action

where appropriate.

---

# 6. UI POLISH

Follow the supplied visual references:

- minimalist
- clean
- soft
- calm
- attractive
- readable
- generous but controlled spacing
- clear hierarchy
- simple cards
- restrained borders
- obvious primary buttons
- consistent typography

Do not copy the reference screens literally.

Use them as visual/UX direction only.

Improve:

- button hierarchy
- button wording
- input spacing
- card spacing
- section spacing
- typography hierarchy
- alignment
- empty states
- instructions
- error placement
- loading states
- disabled states
- success states

Avoid:

- excessive cards
- excessive borders
- excessive text
- huge empty gaps
- unexplained technical wording
- hidden actions
- ambiguous buttons
- decorative UI that competes with the primary action

---

# 7. VALIDATION / ERROR UX

Errors must be actionable.

Bad:

"Give the date a title."

Better:

"Add a title so your partner knows what this date is."

Bad:

"Enter the shared Movie Date ID from your partner."

when the application gives no route for obtaining that ID.

Better:

"Ask your partner to create a Movie Date and share its Movie Date ID with you."

Only show instructions relevant to the current state.

Do not show contradictory instructions.

---

# 8. TOUCH EVENT WARNINGS

Investigate the real cause of:

"Ended a touch event which was not counted..."

and:

"Cannot record touch end without a touch start..."

Determine whether the source is:

- application touch handling
- gesture handling
- navigation
- overlay/modal
- button implementation
- development tooling
- React Native/Expo interaction
- another existing component

Do not suppress warnings blindly.

Fix the underlying application-level problem when it belongs to this project.

If the warning is confirmed to originate exclusively from development tooling
and cannot be corrected at application level, document that finding rather
than introducing an unrelated workaround.

---

# 9. ARCHITECTURE SAFETY

Before modifying functional behavior:

- trace UI state
- trace API request
- trace backend handler
- trace persistence
- trace reload/navigation behavior
- identify the existing source of truth

Do not duplicate state unnecessarily.

Do not add a second persistence mechanism.

Do not introduce a parallel Movie Date model.

Do not create fake local persistence to hide a backend problem.

Do not fix backend behavior with UI-only hacks.

---

# 10. TESTING

Every changed completed layer must have appropriate tests.

At minimum verify:

## Home

- couple state appears correctly
- upcoming date appears when available
- Movie Date appears when available
- empty states remain useful

## Couple

- connected state
- disconnected state
- partner identity
- correct next action

## Dates

- valid date creation
- invalid date rejection
- impossible date rejection
- title validation
- existing dates remain visible

## Movie Date

- create
- persistence
- navigate away
- return
- reload
- ID visibility
- partner joins using ID
- same Movie Date is observed by both users
- readiness state remains correct

## Mobile

- no horizontal overflow
- no clipped controls
- keyboard does not destroy the form UX
- buttons have usable touch targets
- loading state cannot accidentally submit repeatedly
- errors are visible and actionable

---

# 11. REAL DEVICE ACCEPTANCE

Do not declare COUPLE-020 complete from unit tests alone.

Run the existing mobile app on the real phone.

Test the actual user journey:

USER A
→ Couple connected
→ Home
→ Create Date
→ Date appears on Home
→ Open Movie Date
→ Create Movie Date
→ Movie Date ID visible
→ leave screen
→ return
→ Movie Date still exists

USER B
→ Open Movie Date
→ enter shared Movie Date ID
→ Join
→ same Movie Date appears
→ partner state visible
→ readiness works

Also test:

- invalid date input
- empty title
- invalid Movie Date ID
- navigation back/forth
- app background/foreground
- repeated taps
- keyboard open/close
- slow API response

---

# 12. REGRESSION RULE

Before changing a component, identify what currently works.

Do not replace working code merely for stylistic reasons.

Prefer the smallest safe change that produces the UX improvement.

After each functional correction:

1. typecheck
2. tests
3. lifecycle validation
4. reconstruct state if required by workflow
5. inspect git diff
6. verify no unrelated files changed

---

# 13. COMPLETION CRITERIA

COUPLE-020 is complete only when:

- completed screens are easier to understand
- primary actions are obvious
- connection state is obvious
- Date creation does not accept impossible dates
- Date creation no longer feels like raw timestamp typing
- Movie Date survives navigation/re-entry
- Movie Date ID is visible after creation
- partner can understand how to join
- Home surfaces existing shared Date/Movie Date information
- errors are actionable
- mobile layout is clean
- existing functionality remains intact
- no unrelated roadmap features were implemented
- tests pass
- lifecycle validation passes
- real-device testing passes
- git diff contains only intended changes

---

# FINAL TEAM RULE

This is a correction/polish gate.

Do not continue to the next roadmap task until COUPLE-020
is explicitly verified and closed according to the repository workflow.

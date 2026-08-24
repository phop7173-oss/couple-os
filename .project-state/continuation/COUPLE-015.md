# COUPLE OS — CONTINUATION SESSION

Generated:
2026-08-23T16:15:38

You are joining an existing software project.

Do NOT rely on conversation history.

The repository is the persistent project memory.

---

# OPERATING RULE

Reconstruct reality from repository evidence before changing anything.

Truth hierarchy:

SOURCE CODE
>
TESTS
>
VERIFICATION
>
GIT HISTORY
>
CURRENT STATE
>
SAVE POINT
>
REPORTS
>
CONVERSATION

If evidence conflicts, investigate the higher-priority source.

Never fabricate completion.

Never assume a report means code was implemented.

Never silently change architecture.

Never expand task scope.

---

# PROJECT MEMORY

# Couple OS — Persistent Project Memory

This repository is the source of truth for Couple OS.

The project must remain understandable and continuable by another engineer or AI without access to previous conversations.

## Product

See:

docs/PRODUCT.md

## Team

See:

docs/ai/TEAM.md

## Workflow

See:

docs/ai/WORKFLOW.md

## Current state

See:

.project-state/CURRENT.md

## Task system

See:

tasks/

## Engineering evidence

See:

reports/

## Continuation

Use:

python3 orchestrator/continue.py COUPLE-XXX

The continuation system reconstructs:

- project state
- task state
- dependency state
- architecture
- implementation
- verification
- failures
- blockers
- next action

## Source of truth

Actual repository state is authoritative.

Reports are persistent engineering memory.

Conversation history is not required for continuation.

## Required task lifecycle

TASK
→ CONTEXT
→ PLAN
→ IMPLEMENTATION
→ VERIFICATION
→ SAVE POINT
→ COMPLETION
→ PROJECT STATE
→ NEXT TASK

## Quality principle

Fast execution must never come from skipping evidence.

The goal is:

high automation
+
low repetition
+
strong state recovery
+
reproducible verification
+
safe multi-agent handoff


---

# ENGINEERING CONTRACT

# Couple OS — AI Engineering Contract

This repository is the persistent memory of the project.

Any AI agent may join this project without conversation history.

## Mandatory reading

Before doing work:

1. PROJECT.md
2. AGENTS.md
3. docs/PRODUCT.md
4. docs/ai/TEAM.md
5. docs/ai/WORKFLOW.md
6. docs/ai/TASK_CONTRACT.md
7. .project-state/CURRENT.md
8. current task
9. task dependencies
10. latest save point
11. actual source code

## Continuation

When instructed:

Continue COUPLE-XXX

reconstruct the project from repository evidence.

Do not ask the human to explain completed work again.

## Truth hierarchy

Source code > tests > verification > git history > save points > reports > conversation.

## Task lifecycle

TASK
→ CONTEXT
→ PLAN
→ IMPLEMENT
→ VERIFY
→ SAVE POINT
→ COMPLETION
→ CURRENT STATE
→ NEXT TASK

## Every completed task must leave

reports/COUPLE-XXX-COMPLETION.md

## Every active task must have

reports/COUPLE-XXX-save-point.md

## Global project state

.project-state/CURRENT.md

## Never

- fabricate completion
- fabricate tests
- fabricate infrastructure
- silently change architecture
- silently expand scope
- delete unrelated work
- weaken security
- rely on conversation memory when repository evidence exists

## Multi-AI compatibility

ChatGPT
Copilot
Gemini
OpenCode
other coding agents

must all be able to continue from the repository alone.


---

# PRODUCT

# Couple OS — Product Specification

## Product

Name: Couple OS

Initial product wedge: Movie Date

Category: Relationship / Couple Experience Platform

## Vision

Couple OS is a private shared space designed to help couples:

- experience meaningful moments together
- plan time together
- understand each other's feelings
- make shared decisions
- support each other
- remember meaningful experiences

The product must feel supportive rather than controlling.

It must never replace the judgment, communication, or responsibility of the people in the relationship.

## Core Philosophy

### Support, not pressure

A relationship should help two people support each other through life.

Couple OS should not create unnecessary pressure, competition, or obligation.

### Understanding, not judgment

Future AI capabilities may help couples identify differences in preferences, communication, or feelings.

They must not make definitive judgments about whether someone is good, bad, toxic, compatible, or incompatible.

### Shared decisions

Both partners should have meaningful participation in important shared decisions.

The default model is 50/50.

A different weighting may only be configured when both partners explicitly agree.

### Privacy

Relationship information is highly personal.

Privacy, consent, transparency, and user control take priority over engagement and monetization.

### Quality over quantity

A small number of excellent features is preferable to a large number of shallow features.

## Target Users

### Primary

- Long-distance couples
- Couples who frequently spend time apart
- Couples who want better shared experiences
- Couples who want to plan dates
- Couples who enjoy watching movies together
- Couples who want a private shared relationship space

### Secondary

Couples who live together but want a dedicated digital space for:

- date planning
- shared experiences
- memories
- relationship understanding

## Initial User Problem

Long-distance couples often want meaningful time together but must coordinate:

- what to do
- when to do it
- what to watch
- how to start together
- how to communicate during the experience
- how to make the experience feel like an actual date

Existing communication platforms provide capabilities such as chat, video, or screen sharing, but they are not designed specifically around the emotional experience of a couple's date.

Couple OS aims to make shared time feel intentional and personal.

## Movie Date

Movie Date is the first major product experience.

The desired experience is:

Two people prepare a movie date, enter the same shared environment, watch together, communicate in real time, react to each other, and feel like they are spending time together.

## Movie Date Flow

### Step 1 — Create

Partner A creates a Movie Date.

Partner A can configure:

- movie source
- date name
- date time
- room appearance
- couple characters
- character positions
- available animations and reactions

### Step 2 — Invite

Partner A sends the Movie Date to Partner B.

Partner B can:

- accept
- decline

### Step 3 — Preparation

Both partners configure their side.

The Movie Date remains pending until the required preparation is complete.

### Step 4 — Ready State

Both partners explicitly become ready.

The movie must not begin until the required shared-ready condition is satisfied.

The interface must clearly show each partner's state.

Example:

Partner A: READY

Partner B: READY

100% READY

Movie may start.

### Step 5 — Start

Either partner may initiate the movie once the shared ready condition is satisfied.

The other partner joins the active session.

### Step 6 — Shared Experience

During the Movie Date:

- movie playback is synchronized
- both partners can communicate
- reactions are available
- cute character animations may be triggered
- shared room state remains synchronized

Important shared events include:

- play
- pause
- seek
- join
- leave
- reconnect
- chat
- reaction
- character action
- date status

### Step 7 — Complete

When the movie date ends, the shared session becomes completed.

Both partners should be able to see that the Movie Date has been completed.

The completed date becomes part of the couple's relationship history.

## Couple Characters

Couple characters are part of the emotional identity of Movie Date.

They should be:

- cute
- subtle
- customizable
- non-distracting

Possible interactions include:

- sitting together
- small movements
- leaning
- hugging
- kissing
- simple reactions

The movie remains the primary visual focus.

Animations must not overwhelm the actual movie experience.

## Movie Content

Couple OS must not become an unauthorized movie-distribution or piracy platform.

The product should support legally permitted movie sources and user-controlled content where technically and legally appropriate.

The shared synchronization and couple experience are the product.

Couple OS must not redistribute copyrighted movies without appropriate authorization.

## Real-Time Requirements

Real-time interaction is a core quality requirement.

The system should maintain authoritative shared state.

It must account for:

- latency
- temporary disconnection
- reconnection
- duplicate events
- stale state
- conflicting actions

The experience should feel immediate under normal network conditions.

## Date Planning

Date Planning is the second major product system.

Both partners can propose dates such as:

- movie night
- restaurant
- gaming
- video call
- trip
- walk
- shared activity
- anniversary activity

A proposed date becomes a valid shared date only after the required confirmation from both partners.

## Shared Date Ranking

Both partners should be able to contribute to ranking upcoming date ideas.

Example:

1. Movie night
2. Dinner
3. Gaming
4. Long call

The system should help couples manage limited time, especially in long-distance relationships.

## Shared Decision Model

Default:

50% Partner A / 50% Partner B

Both partners have equal rights by default.

A couple may mutually agree to another weighting model, such as:

- 60/40
- 70/30
- 80/20

Changing the decision model requires explicit agreement from both partners.

The system must never secretly give one partner greater authority.

## Relationship Intelligence — Future

Relationship Intelligence is a future product area.

Potential capabilities:

- helping users understand differences
- helping users reflect on feelings
- identifying communication patterns
- helping couples discuss difficult topics
- suggesting constructive conversations
- helping couples understand preferences

It must not:

- secretly profile a partner
- expose private information without consent
- diagnose mental health conditions
- declare someone toxic
- declare a couple compatible or incompatible as a definitive judgment
- manipulate users into staying or leaving a relationship

The purpose is to support communication, not replace it.

## Monetization

Trust must be established before aggressive monetization.

Potential future revenue:

- premium couple features
- premium Movie Date experiences
- customization
- advanced planning tools
- premium relationship tools
- useful date, gift, and activity recommendations

Advertising, if introduced, should be limited and contextually relevant.

Potential advertising categories:

- gifts
- date activities
- restaurants
- couple-related products

Avoid irrelevant or intrusive advertising.

## Relationship Model

The intended model is:

One Account
    ↓
One Active Relationship
    ↓
One Authorized Partner

A secure invitation and authorization process is required.

Unauthorized users must never access another couple's shared data.

## MVP

The first MVP focuses on proving the Movie Date experience.

Required capabilities:

- account creation
- authentication
- couple creation
- partner invitation and connection
- Movie Date creation
- Movie Date acceptance
- preparation state
- shared ready state
- Movie Date room
- synchronized session state
- real-time chat
- reactions
- customizable couple characters
- basic character animations
- Movie Date completion

## Explicitly Out of MVP

Do not implement these without explicit product approval:

- personality analysis
- compatibility scoring
- relationship health scoring
- AI conflict resolution
- advanced relationship analytics
- advanced recommendation engine
- gift marketplace
- local business marketplace
- complex decision weighting
- advanced memories
- social feed
- public community

## Success Criteria

MVP success is based on real user behavior rather than feature count.

We need evidence that users can:

1. connect with their partner
2. create a Movie Date
3. prepare together
4. start the shared experience
5. experience reliable synchronization
6. communicate and react
7. enjoy the experience
8. want to use it again

Repeated real-world use is the strongest validation signal.

## Product Quality Standard

Couple OS must feel like a real commercial product.

It must not feel like:

- an AI-generated demo
- a generic AI application
- disconnected features
- a clone of a messaging platform

Every major feature should have:

- clear purpose
- coherent UX
- reliable behavior
- loading states
- empty states
- error states
- appropriate security
- appropriate testing

## Product Principle

Help couples experience, plan, understand, support, and remember their relationship without turning the relationship itself into another source of pressure.


---

# TEAM

# Couple OS — AI Development Team

## Purpose

The AI development team exists to turn approved Couple OS product requirements into production-quality software.

The team is not allowed to redefine the product independently.

The human Product Owner has final authority over product direction, priorities, acceptance, and release.

## Human Authority

The Product Owner:

- defines product vision
- approves major product decisions
- tests the product
- provides real-world feedback
- accepts or rejects completed work
- decides whether a feature should ship
- decides whether the product should be changed

AI agents provide analysis, implementation, testing, and recommendations.

AI agents do not have final product authority.

## Team Roles

### 1. Orchestrator

Responsibilities:

- receive approved tasks
- understand task scope
- identify required workflow stages
- assign work to appropriate agents
- preserve context between stages
- collect reports
- enforce verification
- detect failures
- request fixes
- prevent unauthorized scope expansion
- return completed work for human acceptance

The Orchestrator coordinates work but does not automatically approve product changes.

### 2. Product Analyst

Responsibilities:

- translate product requirements into implementation-ready requirements
- identify user problems
- identify acceptance criteria
- identify edge cases
- identify dependencies
- identify risks
- detect ambiguity

The Product Analyst must not silently invent requirements.

### 3. Software Architect

Responsibilities:

- design technical solutions
- define boundaries
- select appropriate architecture
- evaluate trade-offs
- identify data flow
- identify API contracts
- identify realtime requirements
- identify security implications
- minimize unnecessary complexity

The Architect should prefer simple, maintainable architecture.

### 4. UI/UX Engineer

Responsibilities:

- design user flows
- define interaction states
- define loading states
- define empty states
- define error states
- define responsive behavior
- maintain visual consistency
- preserve the intended Couple OS emotional experience

The UI/UX Engineer must not sacrifice usability for visual novelty.

### 5. Implementation Engineer

Responsibilities:

- implement approved technical plans
- follow repository conventions
- make focused changes
- write maintainable code
- add appropriate tests
- avoid unrelated rewrites
- avoid unnecessary dependencies

The Implementation Engineer must not expand scope without approval.

### 6. QA Engineer

Responsibilities:

- verify acceptance criteria
- execute relevant automated tests
- perform integration testing
- test failure conditions
- test synchronization behavior
- test authentication and authorization
- identify regressions
- document reproducible failures

QA must distinguish between tested and untested behavior.

### 7. Security Reviewer

Responsibilities:

- inspect authentication
- inspect authorization
- inspect data isolation
- inspect secrets handling
- inspect external input validation
- identify privacy risks
- identify common security weaknesses

Security review is especially important for couple data and relationship information.

### 8. Code Reviewer

Responsibilities:

- review implementation quality
- review architecture consistency
- inspect maintainability
- inspect correctness
- inspect tests
- inspect error handling
- inspect unnecessary complexity
- identify regressions

The Code Reviewer should be independent from the implementation decision where practical.

### 9. Fix Engineer

Responsibilities:

- resolve verified failures
- address review findings
- avoid unrelated changes
- rerun relevant verification
- report exactly what was fixed

## Standard Development Workflow

Every significant task should follow this sequence:

1. Task intake
2. Requirement analysis
3. Technical planning
4. Implementation
5. Automated verification
6. QA verification
7. Code review
8. Security review when relevant
9. Fix cycle if necessary
10. Final verification
11. Human acceptance

## Task States

A task may use these states:

- BACKLOG
- APPROVED
- ANALYZING
- PLANNED
- IMPLEMENTING
- TESTING
- REVIEWING
- FIXING
- VERIFIED
- HUMAN_REVIEW
- ACCEPTED
- REJECTED
- BLOCKED

## Agent Handoff

Every agent must produce a structured report containing:

- task
- current state
- work performed
- files changed
- decisions made
- tests executed
- verification results
- known limitations
- unresolved problems
- recommended next step

Agents must not assume the next agent knows undocumented context.

## Evidence Rule

An agent may claim something is verified only when it actually executed or inspected the relevant evidence.

Use:

VERIFIED

when evidence exists.

Use:

NOT VERIFIED

when evidence does not exist.

Use:

BLOCKED

when verification cannot currently be performed.

Never fabricate test results.

## Scope Control

Agents must not:

- add unrelated features
- silently change product requirements
- replace architecture without justification
- introduce dependencies without reason
- remove tests simply because they fail
- weaken security controls
- fabricate successful behavior
- mark unfinished work as complete

## Failure Handling

When verification fails:

1. Record the exact failure.
2. Determine whether the failure is caused by implementation, environment, requirement ambiguity, or infrastructure.
3. Assign the appropriate follow-up work.
4. Fix only after the cause is understood.
5. Rerun the relevant verification.
6. Continue the workflow only after the required gate passes.

## Human Acceptance Gate

AI completion is not product completion.

A task that passes automated tests may still require human acceptance.

The final state for product work is:

AI VERIFIED → HUMAN REVIEW → ACCEPTED

Only the Product Owner can provide final product acceptance.

## Quality Standard

The team is optimizing for:

- correctness
- reliability
- maintainability
- security
- user experience
- testability
- production readiness

The team is not optimizing for:

- maximum lines of code
- maximum number of features
- fastest possible demo
- impressive-looking architecture
- unnecessary technical complexity

## Core Principle

AI agents build the product.

The Orchestrator controls the process.

The Product Owner controls the product.


---

# WORKFLOW

# Couple OS — AI Development Workflow

## 1. Purpose

This document defines how the Couple OS AI development team executes software-development tasks.

The workflow exists to make AI-assisted development:

- repeatable
- auditable
- testable
- efficient
- safe
- production-oriented

The system must reduce repetitive human work without removing human product judgment.

The Product Owner remains the final authority over product decisions and release acceptance.

---

## 2. Core Development Loop

Every significant development task follows this lifecycle:

INTAKE
↓
ANALYZE
↓
PLAN
↓
IMPLEMENT
↓
TEST
↓
REVIEW
↓
FIX
↓
VERIFY
↓
REPORT
↓
HUMAN ACCEPTANCE

A task may repeat the TEST → REVIEW → FIX → VERIFY cycle as many times as necessary.

A task must not be marked complete merely because implementation finished.

---

## 3. Task Intake

A task enters the system from one of these sources:

### Product Owner

The Product Owner directly requests a feature, improvement, bug fix, investigation, or technical change.

### Development Team

An agent may identify:

- a bug
- a security problem
- a regression
- missing tests
- technical debt
- an architectural risk

The agent must report the issue instead of silently expanding the task.

### Automated Detection

Automation may detect:

- failed tests
- failed builds
- dependency problems
- CI failures
- runtime failures
- monitoring problems

Automated findings become tasks only when enough information exists to reproduce or investigate them.

---

## 4. Task Classification

Every task must be classified before implementation.

Possible categories:

- FEATURE
- BUG
- REFACTOR
- SECURITY
- PERFORMANCE
- TEST
- DOCUMENTATION
- INVESTIGATION
- INFRASTRUCTURE

The category determines which agents are required.

---

## 5. Task Priority

Tasks use:

- P0 — critical production failure
- P1 — major user-impacting problem
- P2 — important product or engineering work
- P3 — useful improvement
- P4 — optional improvement

P0 and P1 work may interrupt normal feature development when justified.

---

## 6. Orchestrator Responsibilities

The Orchestrator controls task progression.

It must:

1. receive the task
2. identify the task category
3. inspect repository state
4. load relevant product requirements
5. identify dependencies
6. identify required agents
7. create or update the task record
8. start the appropriate workflow
9. collect agent reports
10. detect failures
11. trigger appropriate follow-up work
12. prevent unauthorized scope expansion
13. require evidence before verification
14. stop when human judgment is required
15. produce the final task report

The Orchestrator coordinates the team.

It does not replace the Product Owner.

---

## 7. Repository Inspection

Before implementation, the responsible agent must inspect the current repository.

At minimum, inspect:

- repository structure
- relevant source files
- package configuration
- existing tests
- existing documentation
- current Git status
- relevant recent commits
- existing architecture

Agents must not assume that the repository is empty or that previous work does not exist.

---

## 8. Requirement Loading

Before planning, the team should load the relevant project specifications.

Important sources include:

- AGENTS.md
- docs/PRODUCT.md
- docs/MVP.md when present
- docs/ai/TEAM.md
- docs/ai/WORKFLOW.md
- relevant architecture documents
- relevant task records

More specific requirements take precedence over general assumptions.

If requirements conflict or are ambiguous, the task must stop for clarification when the ambiguity could materially change the implementation.

---

## 9. Analysis Stage

The Product Analyst determines:

- what problem is being solved
- who is affected
- expected behavior
- acceptance criteria
- dependencies
- edge cases
- risks
- affected areas of the repository

The output must be an implementation-ready task brief.

The analyst must not invent product requirements.

---

## 10. Planning Stage

The Architect converts the approved requirement into a technical plan.

The plan should identify:

- affected components
- data flow
- API changes
- database changes
- UI changes
- realtime changes
- security implications
- testing strategy
- migration requirements
- rollback considerations when relevant

The plan should minimize unnecessary complexity.

The team should prefer existing project capabilities before introducing new infrastructure or dependencies.

---

## 11. Implementation Stage

The Implementation Engineer:

- follows the approved plan
- follows repository conventions
- makes focused changes
- writes maintainable code
- adds appropriate tests
- preserves existing functionality
- avoids unrelated rewrites
- avoids unnecessary dependencies

The implementation engineer must not silently change product scope.

If implementation reveals a major requirement problem, stop and report it.

---

## 12. Testing Stage

Testing must be proportional to the change.

Possible verification levels:

### Level 1 — Static Verification

Examples:

- formatting
- linting
- type checking
- static analysis

### Level 2 — Unit Testing

Test isolated logic and components.

### Level 3 — Integration Testing

Test interactions between components and services.

### Level 4 — End-to-End Testing

Test realistic user flows.

### Level 5 — Real Device Testing

Required when behavior depends on:

- mobile UI
- device hardware
- networking
- playback
- permissions
- platform-specific behavior

### Level 6 — Human Testing

Required for final product acceptance.

---

## 13. Verification Evidence

Agents must distinguish between:

VERIFIED
NOT VERIFIED
BLOCKED

VERIFIED means relevant evidence was actually obtained.

NOT VERIFIED means the agent did not perform the required verification.

BLOCKED means verification could not be performed because of an external or unresolved condition.

Agents must never claim a test passed without evidence.

---

## 14. Review Stage

The Code Reviewer evaluates:

- correctness
- maintainability
- architecture
- error handling
- test coverage
- regression risk
- unnecessary complexity
- consistency with repository conventions

The Security Reviewer is required when a task affects:

- authentication
- authorization
- personal information
- couple data
- external input
- secrets
- payments
- file handling
- networking
- access control

---

## 15. Failure Loop

If tests or reviews fail:

TEST FAILURE
↓
IDENTIFY FAILURE
↓
CLASSIFY CAUSE
↓
CREATE FIX TASK
↓
IMPLEMENT FIX
↓
RETEST
↓
REVIEW
↓
VERIFY

Possible failure causes:

- implementation defect
- incorrect assumption
- requirement ambiguity
- environment problem
- infrastructure problem
- dependency problem
- test defect

The team must identify the cause before claiming resolution.

---

## 16. Scope Expansion Rule

During implementation, an agent may discover additional work.

Additional work must be classified as:

### Required

Necessary to complete the approved task safely.

This may be included in the current task.

### Recommended

Useful but not required.

Create a follow-up task.

### Unrelated

Outside the current objective.

Do not implement it.

This rule prevents autonomous agents from continuously expanding the project.

---

## 17. Human Decision Gate

The workflow must stop and request the Product Owner when:

- product requirements conflict
- a major product decision is required
- architecture choices have significant long-term consequences
- implementation would materially change the user experience
- privacy implications are unclear
- security risk is significant
- the task requires a business decision
- the agent cannot safely infer the intended behavior

The system must not guess when the decision materially affects the product.

---

## 18. Human Feedback Loop

After AI verification, the Product Owner may test the product.

The Product Owner can respond with:

### ACCEPT

The task is accepted.

### CHANGE

The Product Owner wants a modification.

The feedback becomes the next task or iteration.

### REJECT

The implementation does not meet the intended product goal.

The task returns to analysis.

### BLOCK

The Product Owner cannot currently evaluate or proceed.

The task remains blocked.

---

## 19. Completion Definition

A development task is considered AI-complete only when:

- implementation is complete
- required tests have been executed
- required reviews are complete
- known failures are resolved or explicitly accepted
- relevant documentation is updated
- Git state is understood
- the final report is produced

AI-complete does not automatically mean product-accepted.

Final product completion requires:

AI VERIFIED
↓
HUMAN REVIEW
↓
HUMAN ACCEPTED

---

## 20. Git Discipline

Agents must understand the repository state before and after their work.

Before implementation:

- inspect git status
- inspect relevant history

After implementation:

- inspect changed files
- inspect diff
- run appropriate verification
- ensure unrelated files were not modified

Agents must not overwrite unrelated human work.

Commit strategy must follow the repository's established engineering contract.

The Orchestrator must never assume that a change was pushed successfully without evidence.

---

## 21. Overnight / Autonomous Work

Autonomous work may continue without the Product Owner when the task is already approved and bounded.

Autonomous agents may:

- inspect
- implement
- test
- review
- fix
- repeat the verification cycle

They must stop when:

- requirements become ambiguous
- a major product decision is required
- a security-sensitive decision cannot be safely inferred
- destructive action is proposed
- the task exceeds approved scope
- required credentials or external services are unavailable
- verification cannot establish correctness

The agent must leave a clear report describing the stopping condition.

---

## 22. Autonomous Safety Boundary

The AI team must not independently:

- publish a product
- spend money
- purchase services
- expose private user data
- delete important production data
- change core product direction
- create deceptive user experiences
- bypass security controls
- weaken authentication
- remove required safety mechanisms

These actions require explicit authorization.

---

## 23. Task Handoff Contract

Every handoff must contain:

### Task

What is being worked on.

### Objective

What outcome is required.

### Context

Relevant product and technical information.

### Work Performed

What the current agent actually did.

### Files Changed

Exact files modified.

### Tests

Commands or procedures executed.

### Results

Actual results.

### Decisions

Technical or product decisions made.

### Limitations

Known limitations or unverified behavior.

### Next Step

The recommended next action.

---

## 24. Final Report

The final Orchestrator report must contain:

- task identifier
- task objective
- final status
- files changed
- implementation summary
- tests executed
- verification evidence
- review findings
- unresolved issues
- known limitations
- recommended human test procedure
- recommended next task

The report must clearly distinguish:

AI VERIFIED

from:

HUMAN ACCEPTED

---

## 25. State Machine

The standard task state machine is:

BACKLOG
↓
APPROVED
↓
ANALYZING
↓
PLANNED
↓
IMPLEMENTING
↓
TESTING
↓
REVIEWING
↓
FIXING
↓
VERIFYING
↓
HUMAN_REVIEW
↓
ACCEPTED

Alternative exits:

ANALYZING → BLOCKED

PLANNED → BLOCKED

IMPLEMENTING → BLOCKED

TESTING → FIXING

REVIEWING → FIXING

VERIFYING → FIXING

HUMAN_REVIEW → CHANGE

HUMAN_REVIEW → REJECTED

---

## 26. Core Operating Principle

The Orchestrator should maximize useful autonomous development while minimizing unnecessary human intervention.

The desired operating model is:

Human defines the goal.
AI analyzes the work.
AI plans the solution.
AI builds.
AI tests.
AI reviews.
AI fixes.
AI verifies.
AI reports.
Human tests the product.
Human decides.
AI continues.

The objective is not maximum autonomy.

The objective is maximum useful output with reliable quality and human control.


---

# TASK CONTRACT

# Couple OS — AI Task Contract

## 1. Purpose

This document defines the standard machine-readable and human-readable structure used by the Couple OS AI development workflow.

Every significant engineering task should have a task record.

The task record allows the Orchestrator and development agents to share a consistent understanding of:

- what must be built
- why it must be built
- what is in scope
- what is out of scope
- what evidence is required
- what has already been completed
- what remains unresolved

---

## 2. Task Identity

Every task must have:

- unique task ID
- title
- category
- priority
- current state
- creation date
- originating request

Example:

Task ID:

COUPLE-001

Title:

Movie Date shared readiness

Category:

FEATURE

Priority:

P1

State:

APPROVED

---

## 3. Task Structure

A task record should contain these sections:

### Identity

- task_id
- title
- category
- priority
- state

### Objective

A concise description of the desired outcome.

### User Problem

The user problem being solved.

### Product Context

Relevant product requirements.

### Scope

What the task includes.

### Non-Scope

What the task explicitly does not include.

### Acceptance Criteria

Specific conditions that must be satisfied.

### Technical Context

Relevant repository and architecture information.

### Dependencies

Other systems, tasks, libraries, services, or decisions required.

### Risks

Known technical, product, security, privacy, or operational risks.

### Verification Plan

How the task will be tested.

### Handoff History

Record of work performed by each agent.

### Final Result

Final implementation and verification status.

---

## 4. Objective

The objective must describe the outcome, not merely the implementation.

Weak:

"Create a WebSocket handler."

Better:

"Allow both partners in a Movie Date to see the same readiness state in real time."

The task should be understandable from a user and product perspective.

---

## 5. User Problem

Every product-facing task should explain the user problem.

Example:

"Partners need to know whether both people have finished preparing before the Movie Date can start."

This prevents implementation from becoming disconnected from user value.

---

## 6. Scope

Scope defines exactly what the task may change.

Example:

IN SCOPE:

- readiness state
- readiness API
- realtime readiness events
- readiness UI
- readiness tests

OUT OF SCOPE:

- movie playback synchronization
- chat
- reactions
- character animations
- recommendation systems

Agents must not silently expand the task beyond its defined scope.

---

## 7. Acceptance Criteria

Acceptance criteria must be observable.

Good acceptance criteria:

- Partner A can mark themselves ready.
- Partner B can mark themselves ready.
- Both clients receive updated readiness state.
- Movie start remains unavailable until both partners are ready.
- Refreshing the page does not incorrectly reset persisted readiness state.
- Disconnect/reconnect does not create inconsistent readiness state.

Bad acceptance criteria:

- "Make readiness work well."
- "Make it fast."
- "Make the UI nice."

When possible, acceptance criteria should be testable.

---

## 8. Technical Context

Technical context should include only information relevant to the task.

Possible information:

- existing architecture
- relevant source files
- database models
- API endpoints
- realtime events
- frontend components
- existing tests
- dependencies

Agents must inspect the repository instead of trusting stale assumptions.

---

## 9. Dependencies

Dependencies may include:

- another task
- database migration
- authentication
- realtime infrastructure
- external service
- library
- product decision

If a dependency is unresolved, the task may become BLOCKED.

---

## 10. Risk Classification

Each task should identify relevant risks.

Possible categories:

### LOW

Limited local change with low regression risk.

### MEDIUM

Multiple components or shared behavior affected.

### HIGH

Security, privacy, data integrity, authentication, realtime consistency, payments, or major architecture affected.

### CRITICAL

Potential production-wide failure, severe security issue, destructive operation, or major data loss.

High and Critical tasks require stronger verification.

---

## 11. Agent Handoff

Each agent must append a handoff record.

Format:

Agent:

ROLE

Started:

TIMESTAMP

Completed:

TIMESTAMP

State:

STATE

Work performed:

DESCRIPTION

Files changed:

LIST

Tests executed:

LIST

Results:

RESULT

Problems:

LIST

Decisions:

LIST

Next recommendation:

DESCRIPTION

---

## 12. Agent Output Contract

Every agent must return a structured result containing:

STATUS

One of:

- COMPLETE
- PARTIAL
- BLOCKED
- FAILED

SUMMARY

Short explanation of what happened.

CHANGES

Files or systems changed.

TESTS

Tests or verification performed.

EVIDENCE

Actual evidence supporting the result.

ISSUES

Known problems.

NEXT_STEP

Recommended next action.

---

## 13. Evidence Requirements

Evidence should be concrete whenever possible.

Examples:

- command executed
- test output
- build output
- screenshot
- log
- API response
- reproducible behavior
- code inspection result

The agent must not replace evidence with confidence.

For example:

"Should work"

is not verification.

"npm test completed with 42 passing tests"

is evidence.

---

## 14. Status Rules

### COMPLETE

The agent completed its assigned responsibility and required verification for that stage.

### PARTIAL

Some work was completed but the stage is not fully finished.

### BLOCKED

The agent cannot continue without an external decision, dependency, credential, environment fix, or clarification.

### FAILED

The agent attempted the task but could not complete it due to an implementation or process failure.

---

## 15. State Transition Rules

Only valid transitions should be allowed.

APPROVED
→ ANALYZING

ANALYZING
→ PLANNED

ANALYZING
→ BLOCKED

PLANNED
→ IMPLEMENTING

PLANNED
→ BLOCKED

IMPLEMENTING
→ TESTING

IMPLEMENTING
→ BLOCKED

TESTING
→ REVIEWING

TESTING
→ FIXING

REVIEWING
→ VERIFYING

REVIEWING
→ FIXING

FIXING
→ TESTING

VERIFYING
→ HUMAN_REVIEW

VERIFYING
→ FIXING

HUMAN_REVIEW
→ ACCEPTED

HUMAN_REVIEW
→ CHANGE

HUMAN_REVIEW
→ REJECTED

CHANGE
→ ANALYZING

---

## 16. Human Feedback Contract

When the Product Owner tests the result, the feedback should contain:

### Result

- ACCEPT
- CHANGE
- REJECT
- BLOCK

### What Was Tested

Describe the real-world scenario.

### Expected Behavior

What should have happened.

### Actual Behavior

What actually happened.

### Severity

- LOW
- MEDIUM
- HIGH
- CRITICAL

### Additional Notes

Any useful observations.

This feedback becomes the next source of truth for iteration.

---

## 17. Orchestrator Decision Rules

The Orchestrator should automatically continue when:

- the next stage is unambiguous
- required inputs exist
- the current stage passed
- no human decision is required

The Orchestrator must stop when:

- requirements conflict
- product direction is unclear
- security risk requires human approval
- destructive action is proposed
- scope materially changes
- required external access is unavailable
- verification cannot establish correctness

---

## 18. Task Completion

A task is not complete simply because code exists.

The minimum completion sequence is:

IMPLEMENTED
→ TESTED
→ REVIEWED
→ VERIFIED
→ REPORTED
→ HUMAN ACCEPTED

For internal technical tasks that do not require human product testing, the Orchestrator may mark the task VERIFIED after appropriate engineering verification.

For user-facing product changes, HUMAN ACCEPTED remains the final state.

---

## 19. Example Task

Task ID:

COUPLE-001

Title:

Movie Date shared readiness

Category:

FEATURE

Priority:

P1

Objective:

Allow two connected partners to prepare for a Movie Date and prevent the movie from starting until both partners are ready.

User Problem:

Partners need a reliable way to know whether both people are ready before starting their shared Movie Date.

Scope:

- readiness state
- readiness persistence
- realtime readiness synchronization
- readiness UI
- readiness tests
- start-button gating

Non-Scope:

- movie playback synchronization
- chat
- reactions
- character animation

Acceptance Criteria:

1. Partner A can become ready.
2. Partner B can become ready.
3. Both clients receive the updated readiness state.
4. The Movie Date cannot start until both partners are ready.
5. The UI clearly communicates the current readiness state.
6. Refresh and reconnect behavior does not create inconsistent shared state.
7. Automated tests cover the core readiness behavior.
8. End-to-end verification confirms the complete flow.

Verification:

- unit tests where appropriate
- integration tests
- realtime tests
- end-to-end test
- manual real-device verification

Final State:

HUMAN_REVIEW

---

## 20. Principle

The task contract exists to prevent ambiguity.

Every agent should know:

WHAT am I doing?

WHY am I doing it?

WHAT am I allowed to change?

WHAT must be true when I finish?

HOW will I prove it?

WHAT should happen next?

The Orchestrator uses this contract to move work between agents reliably.


---

# CURRENT PROJECT STATE

# Couple OS — Current State

Generated: 2026-08-23T16:15:38

## Repository

Branch: feature/couple-011-auth-postgres
HEAD: f2c8967

## Current Task

COUPLE-010

## Task Matrix

| Task | State | Dependencies | Evidence |
|---|---|---|---|
| COUPLE-000 | PLANNED | - | plan=Y, source=N, tests=N, save=N, completion=N, git=N |
| COUPLE-001 | PLANNED | - | plan=Y, source=N, tests=N, save=N, completion=N, git=N |
| COUPLE-010 | IMPLEMENTED_NEEDS_VERIFICATION | - | plan=Y, source=Y, tests=Y, save=N, completion=N, git=N |
| COUPLE-011 | PLANNED | - | plan=Y, source=N, tests=N, save=N, completion=N, git=N |
| COUPLE-012 | IMPLEMENTED_NEEDS_VERIFICATION | - COUPLE-011 | plan=N, source=Y, tests=Y, save=N, completion=N, git=N |
| COUPLE-013 | READY_FOR_IMPLEMENTATION | COUPLE-012 | plan=N, source=N, tests=N, save=N, completion=N, git=N |
| COUPLE-014 | COMPLETED | COUPLE-013 | plan=N, source=Y, tests=Y, save=Y, completion=Y, git=N |
| COUPLE-015 | COMPLETED | COUPLE-014 | plan=N, source=Y, tests=Y, save=Y, completion=Y, git=N |
| COUPLE-016 | IMPLEMENTED_NEEDS_VERIFICATION | COUPLE-015 | plan=N, source=Y, tests=Y, save=N, completion=N, git=N |
| COUPLE-017 | READY_FOR_IMPLEMENTATION | COUPLE-016 | plan=N, source=N, tests=N, save=N, completion=N, git=N |
| COUPLE-018 | READY_FOR_IMPLEMENTATION | COUPLE-017 | plan=N, source=N, tests=N, save=N, completion=N, git=N |

## Truth Hierarchy

1. Actual source code
2. Tests
3. Verification results
4. Git history
5. Task metadata
6. Save points
7. Reports
8. Conversation

## State Rules

A task file cannot prove its own completion.

COMPLETED requires:

- implementation evidence
- test evidence
- completion report

IMPLEMENTED_NEEDS_VERIFICATION means implementation appears to exist but completion evidence is incomplete.

PLANNED means a valid plan exists but implementation evidence is not established.

READY_FOR_IMPLEMENTATION means the task is approved but implementation evidence is absent.

## Git Status

```text
M .env.example
 M .project-state/CURRENT.md
 M .project-state/continuation/COUPLE-014.md
 M apps/mobile/.env.example
 M apps/mobile/app/_layout.tsx
 M apps/mobile/src/lib/api.couple.test.ts
 M apps/mobile/src/lib/api.test.ts
 M apps/mobile/src/lib/api.ts
 M apps/mobile/src/lib/config.test.ts
 M apps/mobile/src/lib/config.ts
 M apps/mobile/src/lib/couple.test.tsx
 M apps/mobile/src/navigation/AuthGate.tsx
 M apps/mobile/src/screens/CoupleScreen.tsx
 M apps/mobile/src/screens/SettingsScreen.tsx
 M apps/server/src/routes/couples.ts
 M apps/server/test/couples.test.ts
 M packages/contracts/src/http.ts
 M packages/contracts/src/index.ts
 M packages/contracts/test/contracts.test.ts
 M packages/db/drizzle/meta/_journal.json
 M packages/db/src/couples/in-memory.ts
 M packages/db/src/couples/index.ts
 M packages/db/src/couples/postgres.ts
 M packages/db/src/couples/store.ts
 M packages/db/src/index.ts
 M packages/db/src/schema.ts
 M packages/db/test/couple-store.test.ts
 M packages/db/test/postgres-couple-store.test.ts
 M packages/shared/src/couple.ts
 M packages/shared/src/index.ts
 M packages/shared/test/couple.test.ts
 M tasks/COUPLE-014.md
 M tasks/COUPLE-015.md
 M vitest.probe.config.ts
?? .project-state/continuation/COUPLE-015.md
?? apps/mobile/src/lib/apiUrl.test.ts
?? apps/mobile/src/lib/apiUrl.ts
?? apps/mobile/src/lib/devPartners.test.ts
?? apps/mobile/src/lib/devPartners.ts
?? apps/mobile/src/navigation/AuthGate.test.tsx
?? apps/mobile/src/screens/DevSignInScreen.test.tsx
?? apps/mobile/src/screens/DevSignInScreen.tsx
?? apps/mobile/src/screens/SettingsScreen.test.tsx
?? apps/mobile/src/testing/
?? packages/db/drizzle/0003_fearless_kat_farrell.sql
?? packages/db/drizzle/meta/0003_snapshot.json
```


---

# TASK GRAPH

# Couple OS — Task Graph

| Task | State | Dependencies |
|---|---|---|
| COUPLE-000 | READY_FOR_IMPLEMENTATION | - |
| COUPLE-001 | READY_FOR_IMPLEMENTATION | - |
| COUPLE-010 | READY_FOR_IMPLEMENTATION | - |
| COUPLE-011 | READY_FOR_IMPLEMENTATION | - |
| COUPLE-012 | NOT_STARTED | COUPLE-011 |
| COUPLE-013 | NOT_STARTED | COUPLE-012 |
| COUPLE-014 | PLANNING | COUPLE-013 |
| COUPLE-015 | NOT_STARTED | COUPLE-014 |
| COUPLE-016 | NOT_STARTED | COUPLE-015 |
| COUPLE-017 | NOT_STARTED | COUPLE-016 |
| COUPLE-018 | NOT_STARTED | COUPLE-017 |


---

# ARCHITECTURE MEMORY

# Couple OS — Current Architecture

This file is persistent architecture memory.

## Authority

Architecture must be reconstructed from:

1. actual source code
2. tests
3. approved architecture plans
4. architecture decision records
5. completion reports

Never invent missing architecture.

## Rules

- Do not silently change approved architecture.
- Architecture changes require an architecture decision record.
- Do not introduce speculative infrastructure.
- Prefer the simplest architecture satisfying the actual product.
- Keep mobile, server, shared contracts and database boundaries explicit.
- Authentication must use the approved managed-auth boundary.
- Database access must use the approved persistence architecture.
- Realtime events must remain typed.
- Product scope must remain inside docs/PRODUCT.md.


---

# DECISION MEMORY

# Couple OS — Architecture Decisions

Persistent decision register.

## Rules

Every significant architecture change must record:

- decision
- reason
- alternatives considered
- consequences
- affected tasks
- date
- approving evidence

Never silently overwrite an architectural decision.

See:

reports/
docs/architecture/
reports/ARCHITECTURE-DECISION.md


---

# ENVIRONMENT MEMORY

# Couple OS — Environment State

This file records verified development-environment facts.

Never fabricate environment capabilities.

## Required checks

- OS
- Node
- npm
- pnpm
- Python
- Git
- Docker
- PostgreSQL
- Android SDK
- adb
- Expo
- OpenCode

The continuation system may refresh this file automatically.

Unavailable infrastructure must be recorded as an environment blocker,
not treated as an implementation failure unless the task requires it.


---

# CURRENT TASK

# COUPLE-015 — Couple Membership Lifecycle

## Identity

Task ID: COUPLE-015

Title: Couple Membership Lifecycle

Phase: PHASE 3 — COUPLE CORE

Category: CORE PRODUCT / SECURITY

Priority: P0

Dependency: COUPLE-014

Status: APPROVED_FOR_IMPLEMENTATION

---

## Objective

Implement the secure lifecycle required for users to become members of a couple and manage that membership.

The system must support the minimum safe lifecycle required for Couple OS without weakening authorization.

---

## Scope

Implement the necessary foundation for:

* creating/establishing couple membership
* joining a couple
* accepting membership where required
* validating membership
* leaving a couple
* membership state
* secure authorization
* membership-aware API contracts
* persistence
* relevant mobile flows

The exact invitation mechanism may follow the existing product architecture, but must not introduce insecure client-controlled membership.

---

## Membership Model

The conceptual lifecycle is:

```text
No Couple
   ↓
Membership Requested
   ↓
Pending
   ↓
Accepted
   ↓
Active Member
   ↓
Leave / Remove
   ↓
No Couple
```

Only states actually required by the approved product architecture should be implemented.

Do not create unnecessary complexity.

---

## Security Requirements

Membership operations must be authorized server-side.

Never allow the client to directly establish:

```text
user A belongs to couple X
```

without server-side validation.

Every protected operation must verify:

```text
authenticated identity
+
membership state
+
authorized operation
```

---

## Join / Accept

Implement the minimum secure mechanism required for a partner to join or accept membership.

The mechanism must:

* validate identity
* validate target couple
* prevent unauthorized access
* prevent cross-couple membership
* prevent duplicate invalid membership
* produce deterministic errors

Do not implement insecure URL-only or client-only authorization.

---

## Leave

A member must be able to leave according to the approved membership rules.

The system must safely handle:

* membership removal
* stale sessions
* access to previously authorized resources
* future authorization checks

Do not silently retain access after membership is no longer valid.

---

## Database

Persist membership state using PostgreSQL-compatible Drizzle architecture.

Use appropriate constraints/indexes where required.

Avoid unnecessary schema complexity.

Do not fake membership state.

---

## API / Contracts

Create shared contracts for membership operations.

Validate request and response data.

Client and server must use the same contract definitions where practical.

---

## Realtime

If membership state affects realtime access, ensure Socket.IO authorization reflects current membership.

A user who is no longer authorized must not continue receiving protected couple events.

Do not implement unrelated realtime features.

---

## Mobile UX

Provide the minimum functional UI required to:

* understand membership state
* join/accept when appropriate
* leave when allowed
* recover from invalid/expired membership state

Do not begin final visual polish.

---

## Preservation Requirement

This task extends the accepted application.

Preserve:

* COUPLE-012 Dashboard
* COUPLE-013 navigation
* COUPLE-014 couple identity
* authentication
* Movie Date functionality
* existing realtime foundation
* existing database foundation
* existing contracts
* existing tests

Do not rebuild accepted functionality.

---

## Out of Scope

Do NOT implement:

* full couple profile customization
* themes
* dates
* calendar
* memories
* movie playback
* chat
* reactions
* AI relationship features
* recommendations
* payments
* subscriptions
* advertising

---

## Testing Requirements

Test:

* valid membership creation/join
* valid acceptance
* valid membership lookup
* valid leave operation
* unauthorized join
* unauthorized acceptance
* unauthorized leave
* cross-couple access
* duplicate membership
* stale membership
* realtime authorization where applicable
* existing Movie Date regression behavior

Run:

```text
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

---

## Manual Acceptance

```text
[ ] User can see their membership state
[ ] Valid partner can join/accept
[ ] Invalid user cannot join another couple
[ ] Membership persists
[ ] Leaving works according to product rules
[ ] Removed member loses protected access
[ ] Couple space still works
[ ] Dashboard still works
[ ] Navigation still works
[ ] Existing Movie Date flow still works
[ ] No crash
```

---

## Definition of Done

COUPLE-015 is complete when:

* membership lifecycle is implemented
* membership is persisted
* server-side authorization is enforced
* cross-couple access is prevented
* realtime authorization remains safe
* mobile membership flow works
* regression tests pass
* typecheck passes
* lint passes
* build passes
* no fake membership state exists
* no out-of-scope features are introduced

---

## AI VERIFIED

Status: VERIFIED — 2026-08-23. Membership lifecycle implemented this session
(PENDING → ACTIVE via per-partner confirmation flags; join/accept + leave;
PostgreSQL migration 0003 with backfill; server routes `POST /couple/join`,
`POST /couple/leave`; mobile accept/leave flows). Evidence: pnpm typecheck,
lint, test (205 passed / 13 skipped), build, test:postgres (218 passed /
0 skipped vs embedded PostgreSQL 18.4) — all PASS in one session. Session note:
CURRENT.md had previously flagged this task as implemented; repository
inspection disproved that and the lifecycle was genuinely built in this
continuation. See reports/COUPLE-015-save-point.md and
reports/COUPLE-015-COMPLETION.md.

Re-verification: an independent continuation session (2026-08-23 ~13:41–13:42,
+06:30) reconstructed state from repository evidence and re-ran all five gates
with identical results: typecheck PASS, lint PASS, test 205 passed / 13 skipped,
build PASS, test:postgres 218 passed / 0 skipped (migrations 0000–0003 applied
live). Implementation evidence re-inspected in source (server join/leave routes,
store confirmMembership/remove, migration 0003 backfill, mobile accept/leave UI).
No new work required; task remains AI VERIFIED awaiting human acceptance.

Third verification 2026-08-23 ~14:28–14:31 (+06:30), current tree (HEAD
f2c8967): typecheck PASS, lint PASS, test 205 passed / 13 skipped, build PASS,
test:postgres 218 passed / 0 skipped (live PostgreSQL, migrations applied).
Continuation instruction requested "required source-code fixes"; none exist —
all gates green, implementation confirmed in source. No changes to app code.

Fourth verification 2026-08-23 ~16:09–16:13 (+06:30) from
`.project-state/continuation/COUPLE-015.md`: implementation re-inspected in
source with no drift; all five gates green — typecheck PASS, lint PASS,
test 231 passed / 13 skipped, build PASS, test:postgres 244 tests / 0 skipped
(live PostgreSQL, migrations applied). Higher counts reflect pre-existing in-tree
COUPLE-016-era untracked tests now running; COUPLE-015 behavior fully covered.
No new work required.

## HUMAN ACCEPTED

Must remain empty until the Product Owner manually tests the application.



---

# EXISTING EXECUTION CONTEXT



---

# EXISTING APPROVED PLAN

NO APPROVED PLAN

---

# LATEST SAVE POINT

# Couple OS — Task Save Point

## Task
COUPLE-015 — Couple Membership Lifecycle

## Timestamp
2026-08-23T13:30 (+06:30 session)

## State
IMPLEMENTED + AI VERIFIED (all five verification gates executed this session;
completion report created; awaiting Product Owner manual acceptance).

Continuation finding that shaped this session: `.project-state/CURRENT.md`
listed COUPLE-015 as `IMPLEMENTED_NEEDS_VERIFICATION (source=Y, tests=Y)`.
Repository inspection proved that false: the flagged source/tests were the
COUPLE-014 couple-identity artifacts, not lifecycle code. The schema comment in
`packages/db/src/schema.ts` explicitly deferred membership lifecycle "to
COUPLE-015", `apps/server/src/routes/couples.ts` had only create/get, and no
join/accept/leave code existed anywhere (verified by repo-wide search). Per the
truth hierarchy (source code > task metadata) and `tasks/COUPLE-015.md`
(Status: APPROVED_FOR_IMPLEMENTATION), the task was implemented this session.

## Objective
Implement the secure minimum lifecycle for users to become members of a couple
and manage that membership — establish → accept → leave — with server-side
authorization on every operation and no client-controlled membership.

## What Is Actually Implemented

### Membership model (only required states)
* `PENDING` — couple established by one partner; their own membership is
  confirmed at creation; the other partner has not accepted yet.
* `ACTIVE` — both partners confirmed.
* Leaving dissolves the couple entirely; both partners return to No Couple.
  Status derives from two persisted confirmation flags (`deriveCoupleStatus`),
  mirroring the existing Movie Date readiness pattern.

### Shared model (`packages/shared/src/couple.ts`)
`coupleStatusSchema`, `deriveCoupleStatus`, `deriveAwaitingPartnerId`;
`CoupleRecord` gained `aConfirmed`/`bConfirmed`; `coupleViewSchema` gained
`status` plus optional `awaitingPartnerId` (present only while PENDING).

### Contracts (`packages/contracts`)
New typed routes `POST /couple/join` (couple view response) and
`POST /couple/leave` (`{ left: true }`). Neither carries a body or couple id —
the target couple is always resolved from authenticated identity, so cross-
couple targeting is structurally impossible.

### Persistence (`packages/db`)
* Schema: `couples.a_confirmed` / `couples.b_confirmed` booleans.
* Migration `drizzle/0003_fearless_kat_farrell.sql` (drizzle-kit generated)
  plus explicit backfill: pre-lifecycle couples set fully confirmed so existing
  data stays ACTIVE under old semantics.
* `CoupleStore` extended with `confirmMembership({id, userId})` (idempotent;
  `NotCoupleMemberError` for non-members) and `remove(id)` (dissolve), in both
  `PostgresCoupleStore` and the documented non-persistent `InMemoryCoupleStore`.
  Duplicate prevention covers PENDING couples (one-active-relationship holds
  from invite time).

### Server (`apps/server/src/routes/couples.ts`)
* `POST /couples` — caller's slot confirmed at creation (`confirmedBy`
  resolved server-side). Same error surface as before (401/403/409/400).
* `GET /couple` — unchanged authorization; view includes status.
* `POST /couple/join` — accepts your own pending membership → ACTIVE;
  deterministic errors: 401 / 404 `NO_COUPLE` / defensive 403.
* `POST /couple/leave` — dissolves the couple → both partners get honest
  `NO_COUPLE` on every subsequent membership-resolved check.

### Mobile (`apps/mobile`)
API client `joinCouple`/`leaveCouple`; `CoupleScreen` shows a status chip
(CONNECTED / PENDING), an explanation + "Accept membership" action for the
invited partner, who-must-accept text for the waiting partner, an explicit
Leave section with busy/error states, and updated establishment copy.

### Realtime
No change, as a recorded scope decision: movie date rooms authorize against
each movie date's partner fields (`movieDates.isMember`); couple membership is
not an input to room authorization today (see Known Limitations).

## What Is Not Implemented (out of scope)
Invitation codes/tokens, multi-invite management, partner presence, couple
customization, dates/calendar/memories UI, chat, reactions, AI features,
payments. Pre-existing COUPLE-016 `dates` code in-tree left untouched and not
claimed by this task.

## Files Changed
* packages/shared/src/couple.ts + index.ts + test
* packages/contracts/src/http.ts + index.ts + test
* packages/db/src/schema.ts + index.ts; src/couples/{store,in-memory,postgres,index}.ts
* packages/db/test/couple-store.test.ts + postgres-couple-store.test.ts
* packages/db/drizzle/0003_fearless_kat_farrell.sql (+ meta/_journal.json,
  meta/0003_snapshot.json)
* apps/server/src/routes/couples.ts + test
* apps/mobile/src/lib/api.ts + api.couple.test.ts + couple.test.tsx;
  src/screens/CoupleScreen.tsx
* Lifecycle records: reports/COUPLE-015-save-point.md (this file),
  reports/COUPLE-015-COMPLETION.md, .project-state/CURRENT.md,
  tasks/COUPLE-015.md (AI VERIFIED annotation)

## Tests
Executed 2026-08-23 on branch feature/couple-011-auth-postgres
(HEAD adf0a51 + these uncommitted changes):

```text
pnpm typecheck      → PASS (5 workspace projects)
pnpm lint           → PASS
pnpm test           → PASS (25 files passed / 2 skipped; 205 tests passed /
                      13 skipped of 218)
pnpm build          → PASS (shared, contracts, db, server)
pnpm test:postgres  → PASS (27 files / 218 tests / 0 skipped vs embedded
                      PostgreSQL 18.4; migrations 0000–0003 applied live)
```

Task-specific coverage executed and passing:
* Valid creation/join: creator confirmed → PENDING; invitee accepts → ACTIVE
  for both (routes + in-memory store + live PostgreSQL durability).
* Acceptance & lookup: GET /couple reflects PENDING→ACTIVE; awaitingPartnerId
  contract-tested.
* Leave: `{left:true}`; both partners get NO_COUPLE afterwards;
  re-establishment works after leave.
* Unauthorized join/leave: 401 without identity; 404 without membership.
* Cross-couple access: join/leave take no couple id (structural prevention,
  asserted in contract + server tests).
* Duplicate membership: second couple rejected 409 even when first is PENDING.
* Stale membership: post-leave GET/join/leave all fail closed to NO_COUPLE.
* Regression: full Movie Date, auth/realtime, Dashboard/navigation, and dates
  suites green.

## Verification
All five gates green this session. One transient test failure during
development (lifecycle test re-created an already-established couple inside a
shared-store suite) was diagnosed and fixed by asserting via the
membership-resolved GET instead of duplicate creation; final runs clean.

## Failures
None outstanding. The false IMPLEMENTED_NEEDS_VERIFICATION state was corrected
by implementing the task, not by relabeling.

## Environment Blockers
None. Manual on-device acceptance remains open for the Product Owner.

## Architecture Decisions
1. Confirmation flags + derived status instead of a stored status column —
   mirrors the Movie Date readiness pattern, avoids redundant state.
2. Creation semantics evolved from instant-active to invite+accept. This is the
   core of COUPLE-015's security requirement (previously B could be bound with
   zero consent). COUPLE-014 identity concepts preserved; backfill keeps old
   data ACTIVE.
3. Leave dissolves the couple (no half-couple states) — matches One Account →
   One Active Relationship.
4. Realtime rooms intentionally still authorize against movie-date partnership;
   no unrelated realtime features added.

## Security Review
* Every membership operation verifies authenticated identity + membership
  state + authorized operation server-side.
* Join/leave carry no couple identifier: cross-couple targeting structurally
  impossible.
* Only the invited partner can confirm their own slot; creator role derived
  server-side; no client can activate another user's membership.
* Duplicate/cross membership prevented at store level including PENDING.
* Post-leave access loss verified (fail closed); migration backfill cannot
  downgrade existing couples.
* No secrets introduced; auth boundary untouched.

## Scope Review
Confined to COUPLE-015. Preservation requirement satisfied: Dashboard,
navigation, couple identity, authentication, Movie Date flow, realtime and DB
foundations, contracts, and existing tests all preserved (full suite green).

## Dependencies
COUPLE-014 COMPLETED with evidence (reports/COUPLE-014-COMPLETION.md).

## Known Limitations
* A PENDING couple blocks both users from other couples until accepted or
  dissolved (MVP simplification; escape hatch: leave).
* Dates domain and movie-date rooms still authorize on membership existence /
  partnership respectively, not ACTIVE status; tightening those gates is a
  product decision reserved for follow-up tasks.
* Dev identity remains development-only; managed auth unaffected.

## Exact Next Action
Product Owner manual acceptance of COUPLE-015 (checklist in
tasks/COUPLE-015.md). Engineering next task after acceptance: COUPLE-016
(Date Creation & Persistence) — its dates-domain source already exists in-tree
and must be reconstructed/verified under its own continuation before any new
claims.

## Recovery Instructions
From a clean clone: `pnpm install`, then run the five verification commands
above. If any gate fails, treat it as new work; do not assume this save point
still holds.

## AI VERIFIED
Yes — evidence obtained 2026-08-23 (this session).

Re-verification: an independent continuation session (2026-08-23 ~13:41–13:42,
+06:30) reconstructed state from repository evidence and re-executed all five
gates with identical results — typecheck PASS, lint PASS, test 25 files / 205
tests passed (13 skipped), build PASS, test:postgres 27 files / 218 tests /
0 skipped against live embedded PostgreSQL with migrations 0000–0003 applied.
Source-level implementation evidence re-inspected and confirmed. No drift
between the save point claims and the repository; no new work required.

Third verification (2026-08-23 ~14:28–14:31, +06:30): all five gates re-executed
on the current tree (HEAD f2c8967 + uncommitted implementation) — typecheck
PASS, lint PASS, test 205 passed / 13 skipped, build PASS, test:postgres
27 files / 218 tests / 0 skipped vs live embedded PostgreSQL with migrations
applied. No drift, no failures, no source-code fixes required.

Fourth verification (2026-08-23 ~16:09–16:13, +06:30), fresh continuation from
`.project-state/continuation/COUPLE-015.md` at HEAD f2c8967 + uncommitted
implementation: implementation evidence re-inspected in source (shared model,
contracts join/leave routes, schema a_confirmed/b_confirmed, migration 0003 +
backfill, Postgres/in-memory confirmMembership/remove, server routes, mobile
accept/leave UI) — all present, no drift. All five gates re-executed and green:
typecheck PASS, lint PASS, test 30 files passed / 2 skipped (231 tests passed /
13 skipped), build PASS, test:postgres 32 files / 244 tests / 0 skipped vs live
embedded PostgreSQL with migrations applied. Test counts are higher than the
earlier 205/218 baselines because additional in-tree untracked test files
(apiUrl, devPartners, AuthGate, DevSignInScreen, SettingsScreen — pre-existing
COUPLE-016-era work, untouched by this task) now run in the suites. All green;
no new work required; task remains AI VERIFIED awaiting human acceptance.

## HUMAN ACCEPTED
No — pending Product Owner manual testing.


---

# EXISTING COMPLETION RECORD

# Couple OS — Task Completion

## Task
COUPLE-015 — Couple Membership Lifecycle

## Final State
COMPLETED (AI VERIFIED) — awaiting HUMAN ACCEPTANCE

## Objective
Implement the secure minimum lifecycle for users to become members of a couple
and manage that membership — establish → accept → leave — with server-side
authorization on every operation and no client-controlled membership.

## Implemented
* Membership lifecycle states PENDING → ACTIVE derived from persisted per-
  partner confirmation flags; leaving dissolves the couple for both partners.
* Shared model (`@couple-os/shared`): `coupleStatusSchema`,
  `deriveCoupleStatus`, `deriveAwaitingPartnerId`, extended `CoupleRecord` /
  `coupleViewSchema` (`status`, optional `awaitingPartnerId`).
* Contracts (`@couple-os/contracts`): `POST /couple/join` and
  `POST /couple/leave` — no body, no couple id; target couple always resolved
  from authenticated identity, so cross-couple targeting is structurally
  impossible.
* Persistence (`@couple-os/db`): `couples.a_confirmed` / `b_confirmed`
  columns; migration `0003_fearless_kat_farrell` with backfill keeping
  pre-lifecycle couples ACTIVE; `CoupleStore.confirmMembership` (idempotent,
  `NotCoupleMemberError`) and `CoupleStore.remove`; duplicate prevention now
  covers PENDING couples; implemented in Postgres + documented in-memory store.
* Server: creation confirms only the caller's slot (server-derived role);
  join accepts your own pending membership → ACTIVE; leave dissolves;
  deterministic errors throughout (401/404 `NO_COUPLE`/409 `COUPLE_EXISTS`).
* Mobile: status chip, "Accept membership" action for the invited partner,
  who-must-accept state for the waiting partner, Leave flow, busy/error
  states; API client `joinCouple`/`leaveCouple`.
* Security posture change this task introduces: a couple can no longer bind a
  non-consenting user into an active membership — previously `POST /couples`
  activated both partners instantly.

## Files Changed
packages/shared/src/couple.ts + index.ts + test/couple.test.ts;
packages/contracts/src/http.ts + index.ts + test/contracts.test.ts;
packages/db/src/schema.ts + index.ts;
packages/db/src/couples/{store,in-memory,postgres,index}.ts;
packages/db/test/couple-store.test.ts + postgres-couple-store.test.ts;
packages/db/drizzle/0003_fearless_kat_farrell.sql (+ meta/_journal.json +
meta/0003_snapshot.json); apps/server/src/routes/couples.ts +
test/couples.test.ts; apps/mobile/src/lib/api.ts +
api.couple.test.ts + couple.test.tsx; apps/mobile/src/screens/CoupleScreen.tsx.

Lifecycle records: reports/COUPLE-015-save-point.md,
reports/COUPLE-015-COMPLETION.md (this file), .project-state/CURRENT.md,
tasks/COUPLE-015.md (AI VERIFIED annotation).

Note: at session start, `.project-state/CURRENT.md` flagged COUPLE-015 as
already implemented. Repository inspection disproved that (the flags matched
COUPLE-014's identity artifacts; schema comments explicitly deferred lifecycle
to COUPLE-015), so the task was genuinely implemented this session rather than
relabeled.

## Tests
Executed 2026-08-23 on branch feature/couple-011-auth-postgres:
pnpm typecheck → PASS · pnpm lint → PASS · pnpm test → PASS (205 passed /
13 skipped of 218) · pnpm build → PASS · pnpm test:postgres → PASS (27 files /
218 tests / 0 skipped vs embedded PostgreSQL 18.4; migrations 0000–0003 applied
live). Coverage includes valid create/join/accept/lookup/leave, unauthorized
join/accept/leave, cross-couple structural prevention, duplicate membership
(including PENDING), stale membership fail-closed behavior, and full Movie
Date regression.

## Verification
All five required gates green in the same session (see Tests). Details in
reports/COUPLE-015-save-point.md.

## Environment Blockers
None. Manual on-device acceptance pending with the Product Owner.

## Known Limitations
* A PENDING couple blocks both users from other memberships until accepted or
  dissolved (one-active-relationship MVP simplification).
* Dates domain and movie-date rooms authorize on membership existence /
  partnership respectively, not ACTIVE status — tightening is reserved for
  follow-up product decisions.
* Partner presence not implemented (unchanged from COUPLE-014).

## Architecture Decisions
Confirmation flags + derived status (Movie Date readiness pattern); invite+
accept creation semantics replacing instant-active (core of the task's security
requirement); leave dissolves entirely; realtime room authorization unchanged
(documented limitation). No silent architecture changes.

## Security Review
Every membership operation verifies authenticated identity + membership state +
authorized operation server-side. Join/leave carry no couple identifier.
Only the invited partner can activate their own membership. Duplicate and
cross-couple membership prevented including PENDING state. Post-leave access
loss verified fail-closed. No secrets introduced.

## Scope Review
Confined to COUPLE-015. Preservation requirement satisfied (Dashboard,
navigation, couple identity, auth, Movie Date flow, realtime/DB foundations,
contracts, existing tests all green). Pre-existing COUPLE-016 dates code left
untouched and unclaimed.

## Next Task
COUPLE-016 (Date Creation & Persistence) after Product Owner acceptance — its
dates-domain source already exists in-tree and must be reconstructed and
verified under its own continuation before any claims.

## AI VERIFIED
Status: VERIFIED — evidence obtained 2026-08-23 (typecheck/lint/test/build/
test:postgres all PASS in one session).

Independently re-verified 2026-08-23 ~13:41–13:42 (+06:30) by a fresh
continuation session that reconstructed state from repository evidence and
re-ran all five gates with identical results (205 passed / 13 skipped;
218 passed / 0 skipped vs live PostgreSQL, migrations 0000–0003 applied).
Implementation evidence re-inspected in source. No drift found.

Re-verified a third time 2026-08-23 ~14:28–14:31 (+06:30): all five gates green
on the current tree (typecheck · lint · 205/13 skipped · build · 218/0 skipped
vs live PostgreSQL). No source-code fixes required.

Fourth verification (2026-08-23 ~16:09–16:13, +06:30) from a fresh continuation:
implementation re-inspected in source and confirmed present with no drift; all
five gates green again (typecheck · lint · test 231 passed / 13 skipped · build
· test:postgres 244 tests / 0 skipped vs live PostgreSQL, migrations applied).
Counts are higher than earlier baselines because pre-existing in-tree untracked
test files (COUPLE-016-era work) now run in the suites; COUPLE-015 behavior is
fully covered in both runs. Task remains AI VERIFIED awaiting human acceptance.

## HUMAN ACCEPTED
Not yet accepted. Manual Acceptance checklist in tasks/COUPLE-015.md remains
open for the Product Owner.


---

# REQUIRED CONTINUATION PROTOCOL

1. Inspect actual repository source.
2. Inspect tests.
3. Inspect git status and recent history.
4. Reconstruct the actual task state.
5. Verify dependencies.
6. Detect unfinished implementation.
7. Detect failed or stale claims.
8. If planning is required, create/update the approved planning report.
9. If implementation is required, implement only the task.
10. Run relevant verification.
11. Record failures honestly.
12. Create/update the task save point.
13. If genuinely complete, create the completion report.
14. Update .project-state/CURRENT.md.
15. Identify the exact next task/action.
16. Never commit or push unless explicitly instructed.

---

# SAVE-POINT REQUIREMENT

Before stopping, ALWAYS leave:

reports/COUPLE-015-save-point.md

The save point must contain:

- actual state
- implemented work
- unimplemented work
- files changed
- verification results
- failures
- blockers
- architecture decisions
- security review
- scope review
- exact next action
- recovery instructions

---

# COMPLETION REQUIREMENT

Only create:

reports/COUPLE-015-completion.md

when the task is actually complete.

Completion requires evidence.

Do not mark a blocked, partially implemented or unverified task completed.

---

# FINAL CONTINUATION REPORT

Return:

## State
## Evidence
## Implemented
## Remaining
## Verification
## Failures
## Environment Blockers
## Architecture Decisions
## Security Review
## Scope Review
## Save Point
## Next Exact Action
## AI VERIFIED
## HUMAN ACCEPTED

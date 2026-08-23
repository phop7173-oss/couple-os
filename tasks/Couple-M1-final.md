TASK: M1-FINAL — Development Team Operational Foundation

OBJECTIVE

Finish the Couple OS AI development team infrastructure and freeze it.

The purpose of this task is NOT to improve the orchestration architecture indefinitely.

The purpose is to make the existing development team operational enough to develop the actual Couple OS product.

CURRENT TEAM

YOU
 ↓
OpenClaw Team Orchestrator
 ↓
Architect
 ↓
Developer
 ↓
QA
 ↓
Reviewer
 ↓
GitHub

CURRENT CAPABILITIES

The system already has:

- product requirements
- engineering contract
- AI team definition
- AI workflow
- task contract
- architecture decisions
- task system
- execution context generation
- OpenCode integration
- analysis loop
- planning loop
- implementation bridge
- repository inspection
- reports
- Couple OS repository foundation
- COUPLE-010 application foundation
- M1.1 development-team work

Do NOT redesign these systems.

MISSION

Make the existing team operational and then STOP working on the development-team infrastructure.

The team must be able to execute this lifecycle:

1. Receive approved task
2. Architect analyzes task
3. Architect produces implementation plan
4. Developer implements approved plan
5. QA verifies implementation
6. Reviewer determines PASS or FAIL
7. If FAIL:
      return to Developer with concrete failures
8. Developer fixes
9. QA verifies again
10. If PASS:
      produce final report
11. Human performs final acceptance when appropriate

AUTHORITY

YOU / PRODUCT OWNER:
- product decisions
- scope decisions
- architecture approval for major changes
- human acceptance

OPENCLAW:
- orchestration
- task routing
- context preparation
- stage management
- gate enforcement

ARCHITECT:
- architecture analysis
- implementation planning
- dependency identification
- risk identification

DEVELOPER:
- source-code implementation
- tests
- documentation required by task
- fixing implementation failures

QA:
- test execution
- regression detection
- requirement verification
- security/scope checks

REVIEWER:
- evaluate evidence
- determine PASS/FAIL
- identify remaining issues
- NEVER fabricate success

IMPORTANT

Do not give agents unlimited authority.

No agent may:

- change product requirements silently
- bypass an approved architecture
- push production
- expose secrets
- weaken security
- fabricate test results
- mark HUMAN ACCEPTED
- merge failed work
- implement unrelated features

GIT

Use normal engineering workflow:

feature branch
    ↓
implementation
    ↓
tests
    ↓
commit
    ↓
pull request
    ↓
QA / review
    ↓
merge

Never require the AI team to push directly to main as part of normal development.

If GitHub integration is not yet available, leave GitHub operations as an explicit boundary rather than building another abstraction.

TASK STATE

Use only a small state machine:

PENDING
 ↓
ANALYSIS
 ↓
PLANNED
 ↓
IMPLEMENTING
 ↓
QA
 ↓
REVIEW
 ↓
PASS

Failure:

QA / REVIEW
 ↓
FAIL
 ↓
FIXING
 ↓
QA

Human boundary:

PASS
 ↓
HUMAN ACCEPTANCE
 ↓
DONE

Do not create additional task states unless strictly necessary.

ARTIFACTS

Each task should produce only the useful artifacts:

tasks/<TASK>.md

reports/<TASK>-execution-context.md
reports/<TASK>-analysis.md
reports/<TASK>-opencode-plan.md
reports/<TASK>-implementation-report.md
reports/<TASK>-qa-report.md
reports/<TASK>-review-report.md

Do not create redundant reports.

DEVELOPMENT CONTRACT

Every implementation must obey AGENTS.md.

The final implementation report must distinguish:

VERIFIED
NOT VERIFIED
ENVIRONMENT BLOCKED

Never claim success without evidence.

QA MUST CHECK:

- requirements
- tests
- typecheck
- lint
- build
- relevant runtime behavior
- security
- scope
- git diff

Do not run every possible test for every tiny change.

Use proportional verification.

SPEED REQUIREMENT

This is critical.

The development team infrastructure itself is now considered LOW PRIORITY.

Do not spend additional development cycles optimizing the orchestrator unless it blocks actual product development.

Prefer:

WORKING > PERFECT

SIMPLE > COMPLEX

PRODUCT DEVELOPMENT > ORCHESTRATOR DEVELOPMENT

For normal product tasks:

1. inspect
2. plan
3. implement
4. test
5. review
6. report
7. move to next task

Do not repeatedly redesign the workflow.

FINAL ACCEPTANCE CRITERIA

The setup is COMPLETE when the following are possible:

[ ] OpenClaw can receive an approved task
[ ] Architect can produce a plan
[ ] Developer can implement the plan
[ ] QA can execute relevant verification
[ ] Reviewer can PASS/FAIL
[ ] FAIL can return to Developer
[ ] PASS produces a final report
[ ] Human acceptance remains separate
[ ] Git changes are controlled
[ ] No secrets are exposed
[ ] No product requirements can be silently changed
[ ] Existing Couple OS repository remains intact
[ ] One complete end-to-end task can execute through the pipeline

IMPORTANT FINAL RULE

Once these criteria are satisfied:

STOP MODIFYING THE DEVELOPMENT TEAM.

Do not create M1.2/M1.3/M1.4/etc. merely to improve the orchestrator.

Freeze the development infrastructure.

The next task must be an ACTUAL COUPLE OS PRODUCT DEVELOPMENT TASK.

The team exists to build Couple OS.

It is not the product.

FINAL REPORT

Return:

## Setup Status
COMPLETE or BLOCKED

## Team Pipeline
show the actual working pipeline

## Verified
list commands and evidence

## Blocked
only genuine blockers

## Known Limitations
only limitations that do not prevent product development

## Freeze Decision
state explicitly whether the development-team infrastructure is frozen

## NEXT PRODUCT TASK
identify the next actual Couple OS development task

Do not create another orchestration task after this unless the current system genuinely blocks product development.


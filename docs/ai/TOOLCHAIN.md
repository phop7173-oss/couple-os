# Couple OS AI Engineering Toolchain

## Purpose

This document defines the AI tooling contract used by autonomous Couple OS engineering.

AI tools are development infrastructure. They must not become hidden,
untracked application dependencies.

## OpenCode

Current verified version:

OpenCode 1.18.18

OpenCode is a development-time engineering tool.

Couple OS MUST NOT depend on OpenCode at runtime.

The application must remain buildable, testable, and runnable without OpenCode.

## Model Availability

The model must NEVER be assumed to remain available.

OpenCode providers and free models are external services. They may change,
disappear, become unavailable, be rate-limited, or fail.

The autonomous runner uses:

COUPLE_OS_OPENCODE_MODEL

Default:

opencode/big-pickle

The default is only a fallback configuration.

The runner MUST verify that the configured model currently exists before
starting autonomous implementation.

If the configured model is unavailable:

- do not start implementation;
- do not silently select another model;
- do not invent a replacement model;
- report the configured model;
- report available models;
- stop safely.

## Current Verified OpenCode Models

The model catalog is dynamic.

Models verified during the current engineering session:

- opencode/big-pickle
- opencode/hy3-free
- opencode/mimo-v2.5-free
- opencode/muse-spark-1.2-contributor-free
- opencode/nemotron-3-ultra-free
- opencode/nemotron-3.5-lightning-free
- opencode/x-preview-f-free

This list is NOT a permanent availability guarantee.

The live OpenCode model catalog is the source of truth.

Check it with:

opencode models --refresh

## Selecting the Model

For the current shell:

export COUPLE_OS_OPENCODE_MODEL=opencode/big-pickle

For one task:

COUPLE_OS_OPENCODE_MODEL=opencode/big-pickle ./automation/task_runner.sh tasks/COUPLE-015.md

The runner MUST pass the selected model explicitly to OpenCode.

The runner MUST NOT silently replace an unavailable model.

## OpenCode Authentication

OpenCode authentication is development infrastructure.

The application must never depend on OpenCode credentials.

If OpenCode authentication fails:

- stop the autonomous task;
- preserve the repository;
- report the authentication failure;
- do not modify application architecture;
- do not add application dependencies to compensate.

## Current Development Toolchain

Verified during the current engineering session:

- Node.js 24.19.0
- OpenCode 1.18.18
- Vite 8.2.1
- Vitest 4.1.11
- tsx 4.23.12
- pnpm

Verify with:

node --version
opencode --version
pnpm exec vite --version
pnpm exec vitest --version
pnpm exec tsx --version
pnpm --version

## Dependency Source of Truth

Application dependencies are controlled by:

- package.json
- apps/*/package.json
- packages/*/package.json
- pnpm-lock.yaml

The lockfile is authoritative for the resolved dependency graph.

Never assume a package is available merely because an AI model knows about it.

Before using a package:

1. inspect package.json;
2. inspect the relevant workspace package.json;
3. inspect pnpm-lock.yaml when necessary;
4. verify the installed version;
5. verify API compatibility;
6. run relevant tests.

## Dependency Policy

Before adding a dependency:

1. Check whether the platform already provides the capability.
2. Check whether the application already provides the capability.
3. Check existing workspace dependencies.
4. Check the installed version.
5. Check compatibility with the current toolchain.
6. Prefer stable and maintained libraries.
7. Avoid duplicate libraries.
8. Record important decisions in docs/DEPENDENCIES.md.
9. Update the lockfile with pnpm.
10. Run complete verification.

Do not add a dependency merely because it is convenient.

Do not upgrade a dependency merely because an AI agent recommends it.

## Dependency Upgrade Policy

A dependency upgrade requires an actual engineering reason.

Valid reasons include:

- security fix;
- required bug fix;
- required platform compatibility;
- required API functionality;
- required production support;
- required compatibility with another approved dependency.

Before upgrading:

pnpm why <package>
pnpm list <package> -r

After upgrading:

pnpm install
./automation/verify.sh

If the upgrade causes unrelated breakage, revert it unless the task explicitly
requires the upgrade.

## Toolchain Compatibility

The team must remember the current toolchain constraints.

Important tools include:

- Node.js
- pnpm
- TypeScript
- Vite
- Vitest
- Expo
- React
- React Native
- Metro
- OpenCode

When an error appears, first determine whether it is caused by:

1. application code;
2. configuration;
3. dependency version;
4. tool version;
5. provider availability;
6. environment;
7. network or authentication;
8. test-environment configuration.

Do not rewrite application code to solve a tooling problem without first
identifying the actual cause.

## Testing Toolchain

The project uses Vitest.

Verified version:

Vitest 4.1.11

Run:

pnpm exec vitest --version

Run complete verification:

./automation/verify.sh

The test suite must remain independent from OpenCode.

OpenCode may create or modify tests, but OpenCode itself is not a test dependency.

## React Testing Environment

React tests may produce warnings such as:

The current testing environment is not configured to support act(...)

A warning is not automatically a test failure.

The team must distinguish:

- test failure;
- test warning;
- infrastructure failure;
- provider failure.

If tests pass but warnings remain:

1. record the warning;
2. identify its source;
3. determine whether correctness is affected;
4. fix it in an appropriate task;
5. do not break working tests merely to hide the warning.

## AI Provider Failure

AI provider/model failures are external infrastructure failures.

Examples:

- model unavailable;
- provider unavailable;
- upstream request failed;
- authentication unavailable;
- rate limit;
- network failure.

These are NOT automatically Couple OS application failures.

If OpenCode reports:

Model is unavailable

the runner must stop safely.

Do not retry an unavailable model indefinitely.

Do not silently switch to another model.

## AI Task Isolation

Every autonomous task must have an explicit task definition:

tasks/COUPLE-XXX.md

The agent must never invent a missing task.

If the task definition does not exist:

STOP.

The runner must report the missing task and exit.

## Autonomous Task Reading Order

Before implementation, the agent must read:

- AGENTS.md
- docs/ENGINEERING.md
- docs/DEPENDENCIES.md
- docs/TESTING.md
- docs/DEVELOPMENT-RULES.md
- docs/NEXT-TASK.md
- docs/ai/TOOLCHAIN.md
- the complete active task

Then inspect:

- existing implementation;
- relevant tests;
- relevant architecture;
- relevant product requirements;
- relevant design;
- dependency versions.

## Autonomous Implementation Rules

The AI agent must:

1. implement only the assigned task;
2. preserve accepted functionality;
3. inspect existing code before modifying it;
4. inspect tests before modifying implementation;
5. avoid unnecessary dependencies;
6. avoid unnecessary upgrades;
7. add appropriate tests;
8. add regression tests when appropriate;
9. run focused tests;
10. run complete verification;
11. inspect git diff;
12. stop when the task is complete.

The AI agent must NOT:

- invent product requirements;
- implement future tasks;
- silently change architecture;
- delete product documentation;
- commit;
- push;
- deploy;
- change product scope.

## Verification Gate

Minimum engineering verification:

./automation/verify.sh

A task is not AI-verified unless verification passes.

Verification should cover, where configured:

- typecheck;
- lint;
- tests;
- build.

## Human Acceptance

AI verification does not equal human acceptance.

The project requires human acceptance.

The workflow is:

AI implementation
then
AI verification
then
human review
then
human acceptance

The AI agent must not represent an unreviewed task as human-approved.

## Git Safety

Autonomous engineering automation must not:

- commit;
- push;
- deploy;

unless a separate explicitly approved workflow permits that operation.

Default workflow:

READ
then
PLAN
then
IMPLEMENT
then
TEST
then
VERIFY
then
INSPECT DIFF
then
STOP

## Product Scope Protection

AI tooling must never become a mechanism for changing product requirements.

Product requirements remain controlled by:

docs/product/

Engineering agents may implement approved requirements.

They may not invent new product requirements.

## Source of Truth

Product:

docs/product/

Architecture:

docs/architecture/

Design:

docs/design/

Engineering:

docs/ENGINEERING.md

Dependencies:

docs/DEPENDENCIES.md

Testing:

docs/TESTING.md

Development rules:

docs/DEVELOPMENT-RULES.md

Next task:

docs/NEXT-TASK.md

AI workflow:

docs/ai/

Tasks:

tasks/

Automation:

automation/

## Critical Principle

OpenCode is a development tool.

OpenCode is NOT a Couple OS application dependency.

AI models are NOT permanent infrastructure dependencies.

AI provider availability is NOT guaranteed.

Application dependencies must remain explicitly declared,
version-controlled, reproducible, and independently testable.

The application must remain functional without the AI development team.

# Couple OS Development Rules

1. Read the current task before coding.
2. Inspect existing implementation before designing a new one.
3. Reuse existing abstractions when they fit.
4. Do not add dependencies unnecessarily.
5. Do not upgrade dependencies unnecessarily.
6. Do not downgrade dependencies to hide failures.
7. Test behavior, not implementation details.
8. Add regression coverage for important bugs.
9. Keep changes inside task scope.
10. Run ./automation/verify.sh before declaring completion.
11. Never bypass failing tests.
12. Never include .checkpoints in production test discovery.
13. Never invent missing requirements.
14. Never perform concurrent writes to the same working tree.
15. Preserve backward compatibility unless the task explicitly changes it.

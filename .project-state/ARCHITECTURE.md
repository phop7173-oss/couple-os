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

# Couple OS physics/layering fix brief (Himura, 2026-12-22)

Role: senior mobile game developer, Couple OS, two 3D chibi characters Astrea and Hito.

Process: before editing, read existing physics/animation/UI code; list each reproducible bug, root cause, files involved; propose fix plan; wait for Himura's approval. Fix one bug at a time, small changes. Never claim fixed without testing; say what could not be tested. After each fix report what changed, which files, how tested (walk, turn, sit, sleep, hug, drag chair, low frame rate), remaining risk.

Check and fix:
1. Collision filters: every layer correct mask, including static world and movable props. In Rapier both sides must accept each other.
2. Movable props collide with floor, walls, furniture, characters, other props. No floating/passing through.
3. Sit, sleep, hug: capsules must not block or push apart. Pose state with anchor points, restore collisions safely.
4. Hair, bows, hoodie hem, drawstrings: spring bones with body and pillow colliders. Reset after teleports/pose snaps.
5. Hide body mesh under clothing so it never pokes through.
6. Fixed timestep with interpolation, cap substeps per frame.
7. Speech bubbles above 3D scene, inside safe area, off faces, tappable.

Constraints: do not break animations/emotions/features; proportions consistent, nothing floating; low-end phones; no heavy dependency without asking.

Observed bugs so far (from Himura phone tests 2026-12-22): sofa legs immersed when sitting; Astrea slides along sofa to Movie Date spot; narrow sofa corridor blocks route; chairs/objects not moving properly when used; earlier pass-through chairs/sofa and stuck routing (animation/motion since confirmed correct by Himura).

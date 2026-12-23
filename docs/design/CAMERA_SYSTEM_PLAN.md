# Couple OS — Professional 3D Camera System (Himura, 2026-12-21)

## Reported bugs (Himura phone test)
- Camera shakes/unstable when Hito walks to Astrea.
- Hito blocked by wall when going to another room; camera angle not aligned correctly.
- Room loading/view bad: rooms disappear/appear arbitrarily based on character. Every room is FIXED.

## Audit (known architecture)
- Engine: Three.js isometric cutaway dollhouse in Space `couple-os-living-room-prototype`; procedural characters; A* nav whole house; left dock mobile UI; identity follow-me added §18.
- Root causes to verify/fix in builder audit: (1) follow target updated per-frame from raw character position + facing bias => jitter/oscillation, no dead zone/critical damping; (2) room visibility toggled by current-room render culling => pop in/out, character hidden behind non-faded walls during transitions; (3) camera angle changes during movement => wall occlusion; (4) multiple ad-hoc camera moves (room tabs, peek, overview, shared framing) competing without state priority.

## New architecture (centralized, one controller)
- Single CameraController state machine: IDLE, FOLLOW, WALKING, ROOM_TRANSITION, INTERACTION, SITTING, SLEEPING, COOKING, SOCIAL, MULTI, OBSTRUCTION_RECOVERY, PEEK, OVERVIEW. Deterministic priorities; no scattered hardcoded moves.
- Fixed house: all 6 rooms + hallway always exist in fixed positions; visibility deterministic — current room full, adjacent rooms visible through doorways/cutaway, never arbitrary pop. Room change = camera travels, world does not reload/teleport. Fade only the specific obstructing wall segment (selective, smooth restore), never whole environment.
- Stable follow: critically damped spring (SmoothDamp), dead zone, velocity look-ahead capped, fixed base angle/height (angle aligns via target offset/framing, NOT continuous rotation), no overshoot/oscillation, sub-pixel jitter clamp.
- Action framing per state (sofa, bed, cooking, hug/kiss shared target + distance by separation clamped, walking forward visibility).
- Occlusion: raycast camera->target (throttled, cheap), distinguish camera collision / character occlusion / room visibility; pull-in/elevate/selective wall fade; never penetrate geometry.
- Room transitions: predict destination from nav path, transition zone at doorway, camera glides to destination room framing while character passes door, character visible throughout, no snap/zoom jump.
- Two-user §18 preserved: my character hero, partner chip/invites, shared moments frame both, peek/overview return to me.
- Mobile perf: throttled occlusion checks, particle caps, adaptive quality, OPPO A31 budget.

## Test matrix (14 scenarios in Himura spec)
Walk living room; sofa sit; bed sleep; kitchen interact; two walk together; hug; separate; different rooms; narrow doorway; behind furniture; near walls; consecutive room transitions; rapid direction change; actions near boundaries. Verify: no clipping, no visibility loss, no wall penetration, no obstruction, no shake, no abrupt framing. Report honestly probe vs simulation vs phone-pending; never claim untested.

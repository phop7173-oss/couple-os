# Couple OS physical logic — research + application (2026-12-22)

Himura: apply physical logic correctly, layers, character bubble, clothes and hair are physical objects too. Research how 3D games handle it, apply fix in this app.

## How 3D games do it
- Separate visual mesh from physics body/collider; simple collider shapes (capsule character, boxes furniture), fixed-timestep simulation independent of frame rate, copy body transform to mesh.
- Character = kinematic capsule controller (swept movement, skin width, step/slope limits), not a dynamic ragdoll; pushes movable props, blocked by static world.
- Collision layers + masks: each object has a layer (what I am) and mask (what I hit). Static world mask empty; movers look for world. Triggers/sensors detect without blocking.
- Hair/cloth = secondary motion: spring-bone chains with gravity, stiffness, damping, inertia, pushed out of body capsule colliders (head/torso/thighs) so hair/cloth never clip the body; fixed sim rate, capped displacement. Full cloth vertex sim is high-end; spring bones are the mobile standard.
- Movable props: kinematic/dynamic bodies with friction, hinge joints for doors/lids, hand contact drives movement; static tables/walls never move.
- UI/bubbles live on a screen-space layer above the 3D scene with explicit render order and pointer priority, anchored to world points but clamped to safe area.

## Couple OS layers
WorldStatic (walls/floor/tables) · FurnitureStatic (sofa base, bed, counters) · CharacterCapsule (Astrea/Hito) · MovableProp (chairs, cushions, dishes, popcorn) · InteractableTrigger (approach/seat/action zones, labels) · HairCloth (hair chains, bows, hoodie hem/drawstrings) · BubbleUI (action/speech bubbles, destination chip — always above 3D, never occluded).
Masks: Character hits WorldStatic+FurnitureStatic+partner capsule, pushes MovableProp, senses InteractableTrigger; HairCloth collides with own body capsules + partner torso/head + seat back; BubbleUI collides with nothing, wins pointer over labels/objects.

## Application rules
- Fixed-step physics substeps with interpolation; penetration resolved along contact normal, no tunneling at low fps.
- Seated: hip/thigh/shin/foot contacts on cushion/floor; cushion compression visual only, legs never inside sofa.
- Chairs move only while hand contact + pull/push force; friction stops them; chair vs table/floor collision.
- Hair/clothes lag, sway, settle on walk/turn/sit/hug/sleep; never clip body, sofa back, partner, pillow. Astrea long hair + bows, hoodie hem/drawstrings; Hito cowlick/fringe, hoodie hem.
- Bubbles anchored above character/object, clamped, face-clear, depth-tested off, tappable above labels.
- Prototype: lightweight deterministic solver mirroring this architecture (no heavy WASM physics download on low-end phone); real app can adopt Rapier with same layers/bodies.

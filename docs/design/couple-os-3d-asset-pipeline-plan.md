# Couple OS 3D model + motion preparation plan (2026-12-22)

Goal: accurate design + accurate animation on a low-end phone (OPPO A31 class), exactly two characters, house objects characters truly use. All UI/design decisions are Couple OS product design.

## Recommendation (hybrid, not AI-only)
- Characters: Meshy multi-image generation from the locked turnaround views as a BASE mesh only → Blender cleanup/retopology → custom chibi rig (Rigify or Auto-Rig Pro) → face blendshapes + face texture → Mixamo/CMU clips as base/reference, retargeted → hand-keyframed signature interactions (hug/kiss/sulk/sit/cook) in Blender, Cascadeur optional for polish.
  Why: AI meshes have fused hair/hands/clothing and weak topology; chibi proportions often fail Mixamo auto-rig; accurate contact animation needs IK, foot locking, hand targets and object anchors, which no generator provides.
- Furniture/props: Tripo low-poly or Meshy for hero pieces (sofa, armchair, bed, kitchen set), Blender modular kit for simple/repeated pieces (chairs, tables, shelves, plants) with shared materials/atlas. Moving parts must be separate meshes with correct pivots (chair, cushions, laptop lid, book cover/pages, fridge/oven doors, drawers).
- Rodin: hero detail only; rigging unclear, cost higher. Not the main pipeline.
- Licensing caution: Meshy free = CC BY attribution, Tripo free = public + non-commercial; test free, pay (~$20/mo class) only after a quality test passes and before shipping commercially. Verify current terms at signup.
- Motion sources: Mixamo (free, base clips), CMU Mocap (free), phone-video mocap (DeepMotion/Plask) for two-person drafts like hug, Cascadeur for keyframe polish/physics weight. Final signature motions hand-finished.

## Budgets (low-end Android)
- Character: 8–12k tris LOD0, ~5k LOD1; 1024 texture atlas + 1024 face; 35–45 deform bones, simplified fingers (2 joints), 4–6 hair bones.
- Furniture: 500–3k tris; small props 100–800; shared 512 atlas.
- Scene: <120k tris visible, <80 draw calls. GLB + Draco/meshopt; KTX2/ASTC textures later.
- Scale in meters, feet at origin, forward axis consistent; named bones/sockets; one action per clip.

## Create list (priority)
P0 characters: Astrea + Hito (body, separate hair, face blendshapes: blink/happy/sulk-pout/sad/love/surprised/sleepy/laugh, hoodie, hands, shoes). Outfits later on same rig.
P0 interactive objects (with anchors): sofa 3 seats + cushions, armchair, dining chairs ×4 (owner-marked), dining table, bed + blanket + pillows, desk + laptop (lid/screen), book, TV + remote, stove, oven, fridge, sink, counter, dishes (noodle bowl, cake, chicken, plate, cup, utensils), dresser, stool, clock, calendar.
P1 room kit: walls/floors/doors/windows, bookshelves, plants, lamps, rugs, kitchen cabinets, bathtub, bathroom sink, mirror, wardrobes, clothing rack, cat + cat bed.
P2 props: popcorn, gift box, flowers, photo frames, broom/cloth, phone, bunny plush (optional prop, not part of locked outfit).

Every interactive object ships with metadata: id + label number, approach points, seat hip/hand/foot anchors, hand grips, dish/prop slots, door pivots, action list + availability rules. This is what makes animation accurate.

## Motion list (priority)
Locomotion: idle Happy/Sulk/Sad, breathing/blink additive, walk start/stop/turn, tiptoe.
Seats/bed: chair pull-out → sit → pull-in → stand; sofa sit/relax/cuddle; armchair read; bed entry, sleep, wake/stretch.
Couple: hug front/back/side/seated, cheek kiss, lips kiss, comfort, gift give/receive, wave, sulk crossed-arms, cry.
Object use: cook chop/stir/flip, oven/fridge open-close, carry dish by hand, place dish, eat, drink, typing + mouse, read + page turn, browse shelf, water plant, look out window, brush hair, fridge snack, clean.
Secondary: hair sway, hoodie hem, bow bounce (bone-driven, subtle).

## How (vertical slice first — do not generate everything)
1. Make A-pose turnaround images (arms ~45°, empty hands, feet apart, no props) from the locked design.
2. Free test: Meshy multi-image (front/side/back) for Astrea; remesh ~10k; download GLB. Same test in Tripo low-poly if Meshy fails. Judge silhouette/face/hair/hands against turnaround.
3. Blender cleanup: separate hair/hoodie/shoes, fix hands/face, retopology for deformation (shoulders/elbows/knees/hips), UV/atlas, pivots/sockets.
4. Rig test: Mixamo auto-rig attempt vs Rigify custom chibi rig; pick by deformation quality in sit/hug poses.
5. One vertical slice: Astrea + dining chair + pull-chair-sit + Hito hug from behind; import GLB into prototype; test on OPPO A31 (look, contact, fps) before producing the full asset/motion list.
6. Then batch: Hito, P0 objects with anchors, motion clips in priority order, LOD/atlas pass.

Roles: Muse prepares prompts, specs, cleanup/import scripts and in-prototype tests; Himura owns accounts, any payment decision, and final look judgement.

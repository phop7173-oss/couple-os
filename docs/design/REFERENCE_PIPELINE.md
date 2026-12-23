# Couple OS Reference Pipeline (Himura's links, 2026-12-21)

## Use directly (assets/motion, license-checked)
- **Mixamo** (mixamo.com) — auto-rig humanoid + animation library. Free with Adobe ID; characters/animations royalty-free for commercial projects incl. games; do NOT redistribute raw files or train AI. Best first source for sit/stand/walk/idle/hug clips in production.
- **CMU Mocap** (mocap.cs.cmu.edu) — 2,605 real mocap trials, free for all uses incl. commercially sold products; may not resell data directly; credit appreciated. Human Interaction + Situations categories for hug/everyday behavior timing reference/data.
- **Meshy** (meshy.ai) — image/text-to-3D + auto-rig + animation library. Free plan output CC BY 4.0 (attribution, public); paid plan = private ownership/commercial. Candidate: Astrea/Hito key visual → 3D model → Blender cleanup. Verify current terms before paying.
- **ActorCore** (actorcore.reallusion.com) / **Rokoko Motion Library** (rokoko.com) — paid mocap libraries, higher quality/couple interactions; buy only specific clips needed, check license scope first.

## Reference only (learn, never copy assets/art)
- **The Sims** — social queue, thought/speech bubbles, autonomous needs/activities, object interactions.
- **Animal Crossing** — reaction emotes, cute idle, villager greetings, cozy room feel.
- **Disney Dreamlight Valley** — companion idle/follow, expressive faces, cozy house.
- **Stardew Valley** — theme/colour atmosphere, compact mobile buttons (already adopted).
- **Blender Studio** (studio.blender.org) — open-movie rigs/animation craft, production pipeline.
- **Animation Mentor** — body mechanics, sit-down poses, acting choices.
- **10015 3D Character Pose Tool** — pose blocking reference.
- **Endless Reference** — pose/anatomy reference.
- **Facial Expression Repertoire** — brow/eye/mouth combinations per emotion.

## Production pipeline (when Himura approves)
1. Astrea/Hito final concept (visual bible) → Meshy image-to-3D (paid, private) or Blender sculpt.
2. Blender cleanup: topology, outfit layers, hair, face blendshapes (happy/sulk/sad/love/sleep/blush/tears).
3. Mixamo auto-rig + base clips (idle/walk/sit/stand) + CMU interaction timing; custom keyframe hug/kiss contact in Blender.
4. Export GLB, load in Expo/Three.js, A31 performance budget (low-poly, texture atlas, LOD).
5. Keep license records per asset; no raw-file redistribution.

## Prototype now
Procedural characters stay; apply facial-expression combos, Sims-style thought bubbles/social queue, Animal-Crossing-style reaction emotes, DDV companion idle.

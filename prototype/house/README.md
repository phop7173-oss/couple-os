# Couple OS house prototype

Playable 3D house prototype snapshot approved by Himura on 2026-12-23 ("Current couple os is good").

- `index.html` — self-contained exported prototype (Astrea & Hito, 6-room isometric house, numbered actionable-object labels 1-68, tap-object-to-act bubble UX, toolbar = character only, Happy/Sulk/Sad modes, Movie Date, cooking/dining, physics layers, spring-bone hair/clothes, background music).
- Design authority lives in `docs/design/` in this repo.
- This is a design/UX prototype, not production realtime sync: identity switch and simulated partner are testing aids only. Real pairing/sync stays in the Expo app + server.
- Character design authority: Astrea/Hito turnaround views (see docs/design/CHARACTER_TURNAROUND_2026-12-22.md); refined Blender models are not integrated until Himura approves them.

## Repo layout note
The exported single file was split for GitHub: `assets/three.min.js` is the bundled Three.js, and background music is referenced as `bgm/morning-bossa-nova.mp3`, `bgm/afternoon-lofi-piano.mp3`, `bgm/night-cozy-ambience.mp3` (approved Pixabay tracks, see docs/design/couple-os-background-music-shortlist.md). The MP3 binaries still need adding via GitHub web upload — the snapshot push route only carries UTF-8 text. Everything else is byte-identical to the approved export.

# House integration Milestone 1 — WebView shell

Branch `feature/house-webview-shell` from `feature/house-prototype-design`
(PR #11). Draft PR, merge only on Himura approval. Route A chosen by
Himura 2026-12-24. App + design are NOT finished; this shell is built
flexible for continuous improvement and future features.

## What landed
- `apps/mobile/app/house.tsx` + `src/screens/HouseScreen.tsx`: house
  screen reachable from Home quick actions after login/pairing (AuthGate
  + couple state; unpaired/error states are honest, nothing fabricated).
- House document bundled offline: `scripts/bundle-house.mjs` turns
  `prototype/house/` into `apps/mobile/assets/house/houseBundle*.ts`
  (Three.js inlined, bridge injected). Re-run after prototype updates:
  `node scripts/bundle-house.mjs`.
- Typed versioned bridge in `packages/contracts/src/house-bridge.ts`:
  house -> app `ready`, `actionIntent` (open namespaced action string +
  bounded params, so rooms/objects/wardrobe/Movie Date/chat actions can
  be added without a contract break); app -> house `heroIdentity`,
  `partnerPresence`. All inbound messages validated + size-capped;
  invalid traffic dropped. No secrets cross the bridge.
- Hero identity from real account/couple state; prototype identity
  switch + simulate-partner controls hidden in the app build.
  `characterId` is honestly null until backend character assignment
  exists; house falls back to the configured default character.
- Partner presence from the real couple-realtime socket
  (`CoupleRealtimeClient.onPresence`), or "unknown" until it reports.
  Never simulated.
- Feature flags/config in `apps/mobile/src/lib/houseConfig.ts`:
  movieDateBridge, chat, wardrobe, backgroundMusic — all off until
  their milestones/assets land. New flags need no contract break.
- WebView locked down: bundled HTML only, origin whitelist
  about:blank/data:, navigation blocked, no file access, no mixed
  content, no DOM storage, no multiple windows.
- `react-native-webview` 13.16.1 (Expo SDK 57 bundled version) added to
  `apps/mobile/package.json`. Lockfile: run `pnpm install` once (CI or
  Himura's laptop) — not hand-edited.

## Honest gaps
- Background music MP3s are not in the repo yet; refs fail gracefully,
  flag off. No fake music.
- Action intents are logged only (Milestone 2 = realtime sync).
- Character assignment (who is Astrea/Hito) has no backend yet.
- WebView performance on OPPO A31 is unproven until Himura's phone test.

## Extension points for future development
- New house feature: add actionIntent action string + feature flag,
  implement app-side handler in HouseScreen (later: realtime event).
- New rooms/objects/characters: prototype-side, then re-bundle.
- Movie Date bridge (M4): flag + `movie.invite` intent -> real room.
- Chat (M5): flag + speech-bubble surface from real chat events.
- Wardrobe: flag + `wardrobe.change` intent after model/rig approval.

## Phone test (Himura)
1. `pnpm install`, build dev client / run on OPPO A31 + second phone,
   different networks, same couple account pair.
2. Home -> Our House: house loads offline-fast, hero camera correct,
   no identity switch / simulate controls anywhere.
3. Partner online/offline chip matches the other phone's app state.
4. Walk around, tap objects, reactions: animation smooth on A31?
5. Report: load time, smoothness, any blocking UI.

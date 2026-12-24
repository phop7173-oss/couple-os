# Integration plan: 3D house prototype -> original Couple OS app

Status 2026-12-24: NOT integrated yet. Three layers exist separately:
1. Original app (main): Expo/React Native + Fastify/Socket.IO + PostgreSQL/Drizzle + Supabase auth. Milestones 0-2 merged. Movie Date playback sync COUPLE-023/023B human accepted; Movie Date chat COUPLE-024 AI verified, human acceptance pending.
2. 3D house prototype (Space couple-os-living-room-prototype, snapshot in prototype/house/): all character animation/UX work, simulated partner, local only.
3. New Astrea/Hito 3D models: preview-only in 3D creation chat, integrate only on Himura approval.

## Goal
One app: on each phone, my character is hero in the shared 3D house; partner character is the real partner, live-synced; Movie Date in the living room opens the real synced playback + chat; every house action is a real realtime event between exactly two people.

## Route options
A. WebView house inside Expo (fastest): ship prototype HTML/Three.js in a WebView, bridge events via postMessage to React Native, which talks Socket.IO/Supabase. Pros: reuses 100% of prototype animation/UX now, one codebase. Cons: WebView perf on low-end Android must be proven on OPPO A31; bridge discipline needed.
B. React Three Fiber native port: rewrite house in R3F + expo-gl. Pros: native perf/integration. Cons: large rewrite, animation/routing/physics logic must be re-proven; weeks, not days.
C. Unity/Godot embed: best game tooling, but heavy, new pipeline, app size, and abandons existing Expo investment. Not recommended now.

Recommendation: A first as integration slice, measure on A31; keep B as later optimization only if WebView perf fails. Decision is Himura's.

## Milestones (one at a time, draft PR each, merge only on Himura approval)
1. House shell in app: WebView house screen after login/pairing, hero identity from account (no identity switch), partner presence chip from real partner state. Acceptance: both phones see own hero + partner presence, different networks.
2. Realtime character sync: mode (Happy/Sulk/Sad), position/room, current action, reactions as Socket.IO events with server validation (exactly-two couple room, receiver-mode gating server-side too). Partner character animates from real events, no simulation.
3. Object actions sync: tap-object actions (sit, cook, fridge, sleep) broadcast intent + state; shared actions use invite/accept/ignore; cooking timer authoritative on server (co-op 2x rule), fridge inventory persisted in PostgreSQL.
4. Movie Date bridge: living-room Movie Date invite -> partner joins in house -> opens real Movie Date room (existing playback sync + COUPLE-024 chat) -> leaving returns to house, characters seated on sofa during movie. Acceptance: two devices, different networks, sync + chat + house state consistent.
5. Chat/dashboard/file transfer surfaces from house dock, reusing existing engines; speech bubbles from real chat.
6. Model swap: rigged Astrea/Hito GLB (wardrobe-ready slots) replace prototype characters only after Himura approves models + rig test on A31.
7. Hardening: E2EE decision before Milestone 4 scope, TURN for P2P, deployment choice, Confirm-email ON before real users.

## Rules carried over
- Exactly two people, no public profiles/feeds/strangers/groups; no custom cryptography; no mocks as production.
- All prototype UI/design decisions are product decisions (labels/bubbles on tap, toolbar reactions only, reactions auto-close, hero-per-phone, universal preparation, 47-chair sitting reference, physics layers).
- Acceptance = two Android devices on different networks; merged/CI-green is not human acceptance.
- Nothing merged, purchased, or deployed without Himura approval.

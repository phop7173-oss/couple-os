# House integration Milestone 2 — realtime character sync

Branch `feature/house-realtime-sync` from `feature/house-webview-shell`
(PR #12). Draft PR, merge only on Himura approval. App + design are
NOT finished; built flexible for continuous features/logic.

## Event contract
Socket events (typed in packages/contracts, schemas in
house-realtime.ts):
- `house:join` (ack snapshot: last-known states + pending invites)
- `house:state` ephemeral hero mode/room/position/action, ~4Hz on
  change, throttled client + rate-limited server, NOT persisted
  (meaningless minutes later; would bloat the log)
- `house:action` partner.hug/kiss/comfort/gift/follow + reaction.*,
  ack sent/rejected, receiver-mode gating enforced server-side
  (sulk: comfort only; sad: hug/comfort/gift, no kiss; happy: all)
- `house:invite` / `house:invite-response` shared-action invites
  (movie/cooking/sleep/... open kinds), accept/ignore by invited
  partner only
Durable: mode changes, actions, invites append to the couple event
log (house.mode / house.action / house.invite*) for replay.
Authorization mirrors couple:event: authenticated socket, couple
resolved from membership, ACTIVE re-check, server-derived sender,
couple-room-only broadcast, cross-couple isolation, rate/size limits,
idempotent clientEventId.

## Mobile flow
Bridge heroState -> HouseRealtimeSync -> house:state.
actionIntent partner.*/reaction.*/invite.* -> house:action/invite.
Socket house:state/action/invite -> bridge partnerState/partnerAction
-> injected bridge drives partner character (mode/position/doAction).
Partner offline = last-known labelled stale, never simulated.
Reconnect: house:join snapshot resync + couple replay (existing).

## Extension points
New partner action = HOUSE_ACTION_REGISTRY entry + prototype kind.
New invite kind = open string. New rooms/characters = open strings.
Object-action sync (sit/cook/fridge/sleep) is Milestone 3; Movie Date
bridge M4; chat M5. Feature flag realtimeSync in houseConfig.

## Honest gaps / unverified
- Typecheck/tests/pnpm install not run in this environment (clone
  execution-risk check); pnpm-lock still needs one `pnpm install`.
- Reaction emit from house UI rides actionIntent extension point;
  hero reaction pose also visible via state action. Full reaction
  button wiring lands with object-action sync if needed.
- Partner position is applied directly (no interpolation yet);
  A31 smoothness + two-phone different-network acceptance pending
  Himura. Merged/CI-green is not human acceptance.
- Character assignment backend still absent (characterId honest null;
  hero character reported from house default).

## Next after M2
Exact copy-paste laptop steps (install, dev build, two-phone test)
are prepared only after this milestone, per Himura 2026-12-24.

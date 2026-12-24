# Couple OS — 3D Idle House Game Design v2

Status: concept for Himura's approval (2026-12-21). Supersedes the "pictures in app screens" framing of v1.
Kept from v1: Astrea & Hito identity, pastel palette, heart-star charm, mode-per-person system, Sulk as signature.
Changed: the app IS a house. Characters are 3D, alive, and act in rooms like an idle life-sim game.

## 1. Core fantasy

Open Couple OS → you see **your house from above** (isometric cutaway dollhouse). Your two 3D characters live there. They walk between rooms, sit, read, watch TV, sleep, sulk in a corner, come hug each other. What they do is driven by (a) each person's chosen **mode**, (b) partner **actions**, (c) time of day, and (d) idle autonomy when nobody is directing them. Features are rooms and furniture, not menu pages.

## 2. Camera & house

- Isometric upper view, cutaway walls (dollhouse diorama), gentle pan/zoom, tap a room to focus it.
- Day/night lighting follows real local time; lamps turn on at night.
- Rooms (v1 scope in bold):
  - **Living room** — sofa, armchairs, rug, TV, bookshelf. Home of **Movie Date** (tap TV / sofa), chat on sofa, sulk corner armchair.
  - **Bedroom** — double bed, lamps, wardrobe. Home of **Sleep Together** (healthy feature, §5), wake-up, outfit change at wardrobe.
  - Kitchen — cooking together, "did you eat?" care actions (later).
  - Balcony/garden — plants, morning coffee, memories photos on wall (later).
  - Bathroom/study — future rooms, unlocked by streaks (later).
- Furniture is interactive: tap TV = movie, tap bed = sleep, tap bookshelf = read, tap sofa = sit/chat, tap character = poke/talk.

## 3. Characters alive: behavior system

Each character has a state machine: `mode` (chosen by that person) × `activity` (what the body is doing) × `location` (room/spot).

Modes and how they ACT in the house (not just a face):
| Mode | In-house behavior |
|---|---|
| Happy | walks with bounce, hums (♪), waters plants, dances a little |
| Sulking/Mad | goes to corner armchair, sits crossed-arms, pretends to read (book upside down), huffs 💢, turns away when partner approaches, peeks |
| Missing you | sits by window / looks at partner photo, hugs pillow, checks phone |
| Tired | yawns, slow walk, dozes on sofa, heads to bed early |
| Sleeping | in bed under blanket, Zzz, slow breathing (see §5) |
| Excited | jumps, runs to partner, sparkles |
| Shy/Blushing | hides face, small steps, peeks |
| Busy/Working | at desk with laptop/headphones, "do not disturb" bubble |
| Movie mode | sits on sofa, popcorn, leans on partner |
| Neutral | idle autonomy (below) |

Idle autonomy (when no mode/action): wander to a spot → sit/read/stretch/look out window/pet cat/make tea → repeat. Characters notice each other: passing = wave or heart; same sofa = lean together.

Partner actions (realtime-synced): Hug, Kiss, Heart, Tease, Apologize, Gift, Poke, Call over. The acting character **walks to** the partner and performs it; the receiving character reacts based on mode (sulking: resist → peek → melt → hug back, affection meter fills). This is the signature Sulk loop, animated in the room.

## 4. Signature loop: Sulk → Make up

1. Person A sets mode = Sulking. Their character stomps to the corner armchair, sits, crossed arms, book upside down, 💢 puffs.
2. Person B gets a gentle notification: "Astrea is sulking in the living room…"
3. B chooses Hug / Apologize / Tease / Gift. B's character walks over and performs it.
4. Affection meter rises; A's acting softens in stages (turn away → peek → blush → stand → hug). At full: heart burst, both happy, keepsake moment saved to Memories.
No punishment, no decay — sulking is an invitation, not a penalty.

## 5. Healthy feature: Sleep Together (bedroom)

- Both set a shared bedtime + wake time (target ~8h, adjustable; no medical claims, just a healthy routine helper).
- Wind-down: 30 min before, house lights dim, characters change to pajamas, brush-teeth/reading animation, phones-down prompt.
- Both confirm "going to sleep" → characters get into bed together, blanket, Zzz, room goes night mode. Partner presence shown ("Hito is sleeping too").
- Morning: gentle alarm, characters wake, stretch, make bed; sleep streak + consistency (not duration shaming) shown as hearts/stars; weekly sleep-together report.
- If one partner is late, their character waits reading in bed; no guilt mechanics.

## 6. Other features as house life

- **Movie Date**: living-room TV, both sit on sofa, synced playback (existing WebRTC work), popcorn, reactions float up.
- **Chat**: speech bubbles above heads in-room + full chat sheet when tapped; expression stickers = character acting.
- **Memories**: photo frames on walls / album on coffee table; moments (make-up, movie, sleep streak) auto-saved as polaroids.
- **Dates/calendar**: wall calendar in kitchen; upcoming date = characters prepare (outfits by wardrobe).
- **Customization**: wardrobe (outfits), furniture/decor shop with hearts currency earned from together-actions.

## 7. How to build it — honest options

The concept art is a target look, not a game asset. Real production needs 3D character models + rigs + animations + room models.

**Option A — True realtime 3D (recommended end state)**
Low-poly stylized 3D in the Expo app via Three.js (expo-gl / react-three-fiber), GLB models, skeletal animations (walk/sit/read/sulk/hug/sleep…), baked lighting, one room loaded at a time, 30fps cap for low-end Android (OPPO A31). Characters/rooms modeled in Blender (or commissioned), animations from a shared rig.
Pros: real game feel, characters truly move/act, outfits/rooms extensible. Cons: biggest build; model+animation production is the long pole.

**Option B — 2.5D pre-rendered**
Build characters/rooms in Blender, pre-render isometric sprite animations, composite in 2D (Reanimated).
Pros: runs on anything, looks exactly like renders. Cons: every action × direction × outfit = new renders; walking between furniture is faked; grows heavy fast.

**Option C — Playable prototype first (recommended next step)**
One room (living room) as an interactive preview you can tap here in chat: characters walk to sofa/TV/armchair, sulk mode, hug action, day/night. Low-poly placeholder-quality models to prove feel + performance approach before investing in final models. Then decide A vs B with evidence.

Animation set (first slice): idle, walk, sit, read, sulk-sit (crossed arms + huff), peek, stand, hug (pair), jump, yawn, sleep, wake/stretch, wave, poke-react.

## 8. Scope guardrails

- Exactly two people, private house; no public/social/game-economy bloat.
- Realtime truth: partner character state comes from the existing backend event system; never fake partner presence.
- Performance budget: low-end Android first; reduced-motion + battery-saver mode (static house, fewer idle loops).
- Start: living room + bedroom, modes happy/sulking/missing/tired/sleeping/neutral, actions hug/apologize/tease. Expand rooms after the loop feels alive.

## 9. Logic rules (Himura, 2026-12-21 — authoritative)

Modes are exactly three: **Happy / Sulk / Sad**. Mode = default place + activity + face, looped until changed.
- Happy: Hito works on laptop at desk; Astrea reads in armchair.
- Sulk: Astrea sits living room, arms crossed, sulking face + sulking words. Hito cleans in a loop: chairs → sofa → floor.
- Sad: Astrea sits watching flower, crying. Hito sits on bed like a kid, crying.

Hug/Kiss are actions, not modes. Availability gated by receiver mode: Happy = all; Sulk = Comfort + Gift only (melt to Happy unlocks hug); Sad = Comfort + Hug.
- One taps Hug: initiator walks to partner and hugs there, posture-aware (desk-sitting partner = back hug over chair; reading = side/kneel hug; bed-sitting = sit-beside hug). Both tap Hug: meet at midpoint, front hug. Hold ≥3s, both say "I love you", both return to previous job.
- One taps Kiss: walk over, cheek kiss, posture-aware. Both tap Kiss: meet, lips kiss 3s. Same ending.
- Physics: never pass through furniture or each other; sitting only as intended destination with align→turn→lower sequence, never automatic near a chair; sleeping never automatic; bed entry = side → sit edge → legs up → lie → blanket (no swimming glide), wake is reverse.
- Animation must not feel slow/robotic: easing, anticipation, secondary motion, look-at, varied timing.

## 10. Two independent users + UX (Himura, 2026-12-21)
- Toolbar: LEFT side auto-hiding dock, one-tap hide/show, panels expand from left, small, never cover room center/characters. Request/status text = small top-left toast only.
- Room tabs change camera view only, never move characters. Each person has independent room/activity/mode: A can work while B watches a movie; A can sleep in bedroom while B reads.
- Shared activities are invites, never forced: movie/sleep initiator starts alone, partner gets Join/Decline toast; joining walks over and makes it together. Mode change / Go-to-room moves only that person.

## 11. Intelligent behavior + finished view (Himura, 2026-12-21)
- Characters must not look dumb/brainless: intent + awareness, look-at targets, partner reactions, varied micro-behaviors, context (tiptoe past sleeping partner, cautious near sulk, sidestep/excuse-me).
- Real action animation: working = typing hands/mouse/screen scroll/think-pause; reading = eye scan + hand page-turn; walking = real gait; sit/stand = chair pull/scoot/push-in; cleaning/sulk/sad/movie/sleep each with true motions.
- Room/activity change: character tells partner ("I'm going to the bedroom"), partner replies, finishes current micro-action (bookmark/close book, save laptop), then walks like a real person.
- Mobile buttons compact Stardew-sized (reference only), no blocking/overlap, smart contextual panel. Scene = finished diorama of current room only; no developer outside/other layers visible, camera clamped.

## 12. Full connected house + instant response + real routing (Himura, 2026-12-21)
- Remove 3s delay: actions start visibly within ~300ms, announcement while moving, no blocking wait; hug/kiss hold natural ~2s.
- Route-finding is the weakness to fix: A*/nav graph whole house, inflated furniture obstacles, doorway waypoints, path smoothing with clearance, dynamic partner avoidance, stuck detection + repath. Never walk into blocking objects.
- Organized real house, Stardew-style rooms (theme reference only), furniture reference forms: living room (movie), kitchen (cook/eat), library (Hito work desk, Astrea reading defaults), bedroom (sleep), bathroom (wash/brush, wholesome), dressing room (wardrobe/mirror outfit change), connected by doors + hallway.
- View: current room cleanly framed, doorway glimpse only, follow-through-door pan/fade, house overview toggle tap-to-zoom, no outside/developer layers.

## 13. Hug/kiss choreography — no arrival freeze (Himura, 2026-12-21)
- Receiver keeps posture: sitting B stays sitting, A adapts (behind-chair back hug arms crossed on chest + chin on shoulder, B holds A's forearms; armchair kneel hug; sofa sit-beside side hug; cooking waist back hug; bed-edge comfort hug head-on-chest + back rub; mirror side hug; sleeping = blanket tuck + forehead kiss only).
- Continuous blend approach→anticipation (arms open while walking, receiver looks up/leans)→contact→hold sway→gradual release→resume activity. No freeze/dumb stand, no both-standing reset.
- Cheek kiss single-tap posture variants; lips only both-tap meet. Comfort/gift kneel eye-level, melt stages for sulk.
- Researched references: 3D Poser hugging pose reference, back-hug pose reference (mechanics: arms over/under never through, heads over shoulder, sitting hug hips forward upper bodies turn).

## 14. Free choice/movie/room defaults/mobile-only (Himura, 2026-12-21)
- Movie Date: A taps → only A routes to sofa and sits waiting; no day→night/background change; movie features start only when B joins and sits beside. Either leaves independently.
- New rooms (kitchen/library/bathroom/dressing): Go = only that person, standing idle default, activities optional after arrival. Living/bedroom defaults as previously set.
- Free movement: tap character select, tap floor walk there; furniture contextual chip.
- Solid/cute character+object quality, clear readable face expressions at mobile size. Mobile-only UI/UX, no PC/laptop hover-style features.

## 15. Advanced chat (Himura, 2026-12-21)
- Telegram/Messenger-standard mobile chat: full-screen sheet, keyboard-safe via visualViewport (input above keyboard, last message visible), partner left / mine right grouped bubbles, timestamps, date/unread dividers, typing indicator, sent/delivered/seen, reactions, reply/quote, pin, emoji/stickers, quick heart, theme accent colors (Astrea pink / Hito lavender), search, dock unread badge, in-house speech-bubble sync. Prototype simulation labeled honestly.

## 16. Realistic motion system (Himura, 2026-12-21)
- No sudden sit/stand/pose swaps: anticipation→action→contact→settle, hips lead/spine follows/head last, arcs, slow in/out, follow-through hair/cloth, subtle squash-stretch, personality timing (Astrea bouncy, Hito calm; sulk heavy, sad slow).
- Sit = look/step/turn, hips back + torso counter-lean, hand armrest, pelvis-seat contact frame, cushion compress, settle/scoot. Stand = scoot edge, feet under knees, lean forward weight to feet, hands press, hips rise, stabilize.
- Physical touch anti-ghost: collision volumes, hands land on body surfaces with pressure squash, receiver yields/absorbs, arms wrap around never through, kiss nose-offset + cheek squash, contact shadows.
- Expanded animation library for every activity/reaction.

## 17. Prop orientation truth (Himura, 2026-12-21)
- Laptop screen faces character (user sees lid back + glow), hands on keyboard home row, ergonomic elbows/forearms/wrists, gaze at screen.
- Book: dark single-colour cover outward, soft-white pages facing reader, thumbs anchor spread, fingers behind cover, page turn pinch-lift-arc-settle from reader's right to left; pages never presented to user.
- All props audited same rule (phone/TV/mirror/pan/cup/gift/cloth/toothbrush): correct facing, hand contact, gaze target.

## 18. Two users, one character each — my character is my hero (Himura, 2026-12-21, PERMANENT)
- Couple OS is for exactly two users; each user owns exactly ONE character (User 1 = their character, User 2 = partner character). Never design UI/UX as if one user controls both equally in production; prototype "As Astrea/Hito" switch is testing only.
- On my phone, MY character is vital/central: camera follows my character, view angle aligns with my character's movement/facing (smooth follow, look-ahead in movement direction, gentle angle bias so my character's face/action reads best), my character framed hero-size and never hidden behind dock/panels.
- Partner character is present and alive in my view, but secondary: partner status/mood/activity shown as small presence chip; partner actions arrive as invites/notifications/toasts, never hijack my camera unless I tap partner chip / accept invite / shared moment starts.
- Controls prioritize my character: primary dock/actions = my mode, my activities, my reactions; partner interactions (hug/kiss/comfort/gift/invite) are actions MY character performs toward partner. I cannot set partner's mode/activity directly in production UX.
- Vice versa on partner's phone: their character is their hero, mine is secondary. Same shared world, two personal viewpoints.
- Camera rules: follow-my-character default; room tabs peek (temporary) then ease back to my character; house overview is optional map, returns to my character; shared moments (movie joined, hug/kiss, sleep together) frame BOTH characters together; manual pan/orbit allowed but "⌖ Me" button recenters instantly.
- Identity: my character accent color/theme on my UI (Astrea pink / Hito lavender), my avatar/name in status, partner chip smaller.

## 19. Default character names (Himura, 2026-12-21)
- Girl = **Astrea** (ash-rose twin tails, gold star hairpin, pink accent). Boy = **Hito** (navy hair + lavender streak, headphones, lavender accent). These replace working names Hana/Ren everywhere (prototype, chat, docs). Users may rename their own character later; defaults are Astrea & Hito.

## 20. Professional camera system (Himura, 2026-12-21)
- Bugs: follow shake Hito->Astrea, wall blocks character room-to-room, rooms disappear/appear arbitrarily. Every room FIXED; world never reloads/pops.
- One centralized state-driven CameraController (IDLE/FOLLOW/WALKING/ROOM_TRANSITION/INTERACTION/SITTING/SLEEPING/COOKING/SOCIAL/MULTI/OBSTRUCTION_RECOVERY/PEEK/OVERVIEW), deterministic priorities, no competing controllers/hardcoded moves.
- Critically damped follow, dead zone, capped look-ahead, fixed base angle/height (alignment via framing offset, not constant rotation), no jitter/overshoot/snap/sudden zoom.
- Occlusion: throttled raycast, selective obstructing-wall fade with smooth restore, camera never penetrates geometry, furniture stays consistent.
- Room transitions predicted from nav path; camera glides through doorway zone, character visible throughout.
- Action framing (sofa/bed/cook/hug shared target), §18 two-user hero rule preserved. Full plan: CAMERA_SYSTEM_PLAN.md. 14-scenario test matrix, honest reporting.

## 21. Room-based features, user-chosen behavior, real time (Himura, 2026-12-22)
- Features split by room; feature button appears only when MY character is in that room: Living=Movie Date, Kitchen=Cooking, Bedroom=Sleep, Bathroom=Bath+Change clothes, Library=Skills (new dishes/recipes/jobs), Dressing=Change (with bath feature). Toolbar/dock holds ONLY character actions/behaviours (mode, go room, actions, reactions, partner interactions, chat) — no room features in toolbar.
- Only Movie Date is developed now; other room features are placeholders ("coming soon", feature-by-feature later), not fake-working.
- NO automatic behavior: characters do not auto-work/read/clean/wander/want. User clicks what their character does (actions/behaviours options). Idle = breathing/blink/look only. Partner visible + interactable exactly as current; only auto->user-choice changes. Mode defaults become user-chosen behaviours, not auto loops.
- Real-world time 24/7 Mon-Sun (device timezone): house clock/date real, day/night ambience follows real time, Sleep feature available ONLY at night (define night window, disabled with reason in daytime).
- Bedroom: wall calendar (tap = date/month view) + bedside-table clock showing real time (tap = enlarged time/date/day).
- Clarification: default animation stays ON always (breathing/blink/sway/hair-cloth/expression/mode posture + animation inside chosen behaviour); only automatic decisions stop. Never frozen/statue.

## 22. Kitchen Cooking, Co-op & Shared Dining (Himura, 2026-12-22)
- Kitchen room feature (button only in kitchen): recipe menu at station, exactly 3 unlocked recipes data-driven: Noodles, Chocolate Cake, Chicken Dish. Solo 100% duration; partner joins = exactly 2x (remaining time halved, join/leave adjusts rate, one authoritative session timer, no restart/duplicate).
- Partner options while A cooks: Join cooking (complementary role/station), Wait at dining table (alive waiting animation), Request a dish (speech bubble, accept/decline, queue, no interrupt).
- World-space progress ring above station: dish icon, green fill, countdown, completion check + feedback, never covers face.
- Dish-specific cooking + eating animation sequences (spec docs), real object interaction: anchors, hand attachment carrying, placement on surfaces, oven open/close, no floating/teleport/clip/ghost.
- Serving: carry dish to dining table, free seat align/sit/place, partner serving, late join eating, shared serving state no duplicates, food only from completed session.
- Camera existing controller COOKING/SOCIAL/MULTI framing both; art Couple OS pastel cozy, references inspiration only. Docs: docs/features/cooking-dining/ (spec, animation, state machine, recipe schema, plan). Production sync: authoritative session state idempotent events (prototype local labeled).

## 23. Scale fit, chair use, all-side hug, face redesign (Himura, 2026-12-22)
- Characters too big vs house/chairs/assets: consistent scale system (door/chair seat=knee/table=waist/counter=hip/bed length), audit all rooms, faces still readable.
- Proper chair: pull chair out by hand, step around, back up, sit, pull in; stand push back/in. Chair state tracked, no clip.
- Hug from any side by approach direction + receiver posture/situation: front/back/left/right/seated/cooking/bed variants, not only face-to-face. Kiss cheek side variants.
- Faces redesigned cute anime: medium oval eyes iris+highlights+lash, tiny nose, small mouth, blush, brows, hair framing; no big eyes/big mouth; Astrea feminine rose, Hito calm blue-violet; all expressions remapped.

## 24. Dining logic (Himura, 2026-12-22)
- No dish on table = cannot eat; can sit at marked chair, wait gently, request partner cook. Eating animation only when actually eating own dish; otherwise gentle sitting default animation.
- One person = one dish at a time; one dish cannot be eaten by two. Cook again for second person. Cooked dish may be placed on table uneaten, left for partner.
- Kitchen dining chairs marked per character (Astrea pink / Hito lavender marker+name); only owner sits there, proper pull-chair -> take seat -> sit -> pull in, never pass through chair.
- Carrying dish + arrive table => options appear: Place for me (front of my marked chair), Place for partner (front of partner marked chair), Keep carrying. Placed dish owner = that seat's person; Eat option only for owner seated with dish in front.

## 25. Sofa Proper Use (2026-12-22, Himura)
Character must never pass through sofa/armrest/backrest/coffee table. Sofa has claimed cushion seat spots with hip/hand/foot anchors and front entry/exit points. Sit sequence: route to front of free spot -> face sofa -> turn -> back up calves to seat edge -> reach back hand armrest/seat -> hips back + knees bend -> lower to front edge -> scoot back to backrest -> cushion squash settle -> feet flat, hips/knees ~90deg. Stand reverse: scoot front, feet under knees, hands push armrest/seat, lean nose-over-toes, rise, pause, walk away from front. Postures by situation: upright, relaxed armrest lean, cuddle adjacent (Movie Date join sits beside, lean/head shoulder/arm around), sulk corner, sad sit beside comfort. Tap sofa shows Sit / Movie Date / Relax / Cuddle (partner present) options in-room only; occupied spot rejected, choose other free spot. Popcorn/blanket physical on lap/between, held by hand.

## 26. Preparation Actions Before Sitting/Actions (2026-12-22, Himura)
No sudden sit/stand/action. Every seat use has visible pre-movement: look/decide, prepare object (chair: hand on back, pull out, adjust angle/distance, check space; sofa: choose spot, move/plump cushion, pat seat, place item/popcorn), prepare body (smooth skirt/clothes, position feet, turn, calves to edge, hand support), anticipation weight shift, then sit, then settle/post-adjust. Same principle all actions (stand, bed, cooking, hug/kiss, work/read). Preparation overlaps approach, readable but not slow delay; personality/mode variation; interruptible by new user choice.

## 27. Universal Object Interaction Protocol (2026-12-22, Himura — whole app)
EVERY action using an object must obey preparation logic, no exceptions: 1 Decide/look (gaze to object, announcement if partner-relevant) 2 Approach correct side/entry point, route around obstacles, stop at use distance 3 Prepare object (pull/adjust chair, move cushion, open door/fridge/oven/wardrobe/laptop/book, turn on tap/TV, pick up tool/remote/utensil by hand) 4 Prepare body (feet position, smooth clothes, free hands/place held item, face object) 5 Anticipation (weight shift, reach wind-up, breath) 6 Contact/use (hand anchors on object, object moves only with hand contact, gaze on task, no clip/float/teleport) 7 Finish/release (close, put down, push chair in, tidy cushion/blanket, restore object state) 8 Settle/exit (step back clear, posture/expression settle). Applies: sofa/chair/armchair/bed, desk/laptop, book/bookshelf, TV/remote/popcorn, kitchen stove/oven/fridge/sink/counter/dish/utensil, dining table, bathroom sink/mirror/toothbrush/towel, wardrobe/mirror/clothes, door/window/plant/cleaning cloth, gift/phone, partner hug/kiss/comfort. Object claims prevent double-use; occupied/busy shows reason or queue/request. Interruptible safely: release object, restore, then new action. Prep overlaps approach, readable not delaying; personality/mode variation.

## 28. Character Visual Replacement (2026-12-22, Himura reference board — supersedes prior appearance)
Reference: CHARACTER_REFERENCE_BOARD_2026-12-22.jpeg is visual authority. Appearance replacement only; preserve rig/animation/state machine/movement/IK/interactions/camera/gameplay. Chibi doll proportions ~2.2 heads, head ~45% height, round soft face, large glossy brown eyes with highlights, tiny nose/mouth, pink blush. Palette #2F2120 #FFF0E6 #FAF5EB #282B2B #E25858 #EED2D2. Hito: dark-brown messy voluminous hair + cowlick, cream oversized hoodie kangaroo pocket + small paw print, charcoal loose pants, cream chunky sneakers. Astrea: long dark-brown hair, straight bangs, pink side bows, cream oversized hoodie pink bow drawstring, white bunny plush accessory, black shorts, white socks, cream shoes; slightly shorter than Hito. Expressions from 12-grid (neutral/happy/big smile/laugh/sad/cry/pout/surprise/blush/sleepy/confused/heart-eyes) mapped to existing expression system. Adapt mesh to existing rig/anchors: same total height/floor contact/seat hip/hand reach; adjust visual offsets only. Names Astrea/Hito and personalities unchanged. Old appearance assets kept until new pass validated.

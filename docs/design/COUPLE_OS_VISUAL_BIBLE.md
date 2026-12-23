# Couple OS — Visual Identity & Character Design Bible v1

Status: **Design lock candidate — awaiting Himura's approval. No app coding from this yet.**
Date: 2026-12-21
Direction: soft anime + premium collectible doll + modern Japanese character design + soft romantic, cool/fashionable, emotionally expressive. Original identity; no copied characters, branding or assets from any reference.

## 1. The signature idea

**Two people, one orbit.** A thin pastel orbit ring (pink → lavender → powder blue → peach) loops around the pair, with two small hearts travelling on it — one pink, one lavender. The orbit is the logo motif, the loading animation, the "synced / connected" indicator, and the frame of the home hero card. Distance becomes an orbit: always apart in space, always circling the same center.

**Matching charm:** both characters wear the identical gold **heart-star charm** (hers on her bag, his on a waist chain). It is the couple symbol inside the product: make-up rewards, streaks, gifts and the app icon all use the heart-star.

## 2. Characters (working names — Himura may rename)

Proportions (both): slightly oversized head, compact body ≈ 3.5–4 heads tall, large expressive eyes with star highlights, small nose/mouth, soft rounded face, delicate cel shading with soft gradients. Cute but fashionable and mature — never baby/toddler.

### Astrea — Character A
- Personality: playful, affectionate, slightly mischievous, expressive, sometimes dramatic and sulky.
- Silhouette: long wavy **ash-rose** hair in two low twin tails with cream ribbons; straight soft bangs.
- Face: big **rose-pink** eyes, star highlights, strong blush, expressive brows.
- Signature item: **gold star hairpin** (her left side) — never moves, never removed.
- Outfit (default): oversized cream knit sweater with pink sleeve stripes, pink pleated skirt, white leg warmers, pastel-pink platform sneakers, lavender crossbody bag with heart-star charm.
- Emotion tells: puffed cheeks + crossed arms = sulk; teary sparkle eyes = about to cry; wink + finger heart = teasing.

### Hito — Character B
- Personality: cool, playful, caring, slightly teasing, secretly affectionate.
- Silhouette: tousled layered **dark navy-black** hair with one **lavender-blue front streak**; taller than Astrea by ~half a head.
- Face: calm half-lidded **blue-violet** eyes, small star highlights, teasing smirk, faint blush he tries to hide.
- Signature item: **black headphones around neck** + heart-star charm on waist chain.
- Outfit (default): oversized muted-lavender hoodie (powder-blue inner hood), cream tee, charcoal wide-leg cargos, white/powder-blue chunky sneakers.
- Emotion tells: hand behind head + sweat drop = caught/guilty; looking away + blush = shy; headphones on = movie/focus mode.

### Consistency rules (QC gate for every future asset)
1. Hair shape/color, eye color/design, star hairpin, lavender streak, headphones and heart-star charm never change.
2. Same face structure and proportions in every pose/expression; only brows, eyes, mouth, blush and body language change.
3. Outfit changes keep the palette family and at least one signature item per character.
4. Readable at 48px: silhouette + hair color + one signature item must identify each character.

## 3. Asset library (this package)

`assets/`
- `01-hana-ren-key-visual.webp` — identity key visual / hero pair
- `02-turnaround-sheet.webp` — front / three-quarter / side / back, both characters (+ palette swatches)
- `03-expression-sheet.webp` — 16 expressions (8 per character)
- `04-ui-home-sulk-chat-movie.webp` — high-fidelity UI mockups: Home, Sulk, Chat, Movie Date
- `turnaround/hana_{front,three-quarter,side,back}.webp`, `ren_…` — individual views
- `expressions/{hana,ren}_{happy,angry,sulking,crying,blushing,shy,sleeping,excited}.webp` — individual expression cards

Still to produce after character approval (batch 2): neutral idle full-body singles, face close-ups, hugging pair pose, missing-partner pose, animation pose sheets (stomp, jump, crossed arms, sleeping), transparent-background production assets, and UI screens 5–10 (showcase, emotional status, affection/reconciliation, memories, customization, profile/settings).

**Honest production note:** these sheets are the design lock/reference. Production animation assets must be rebuilt as layered, transparent artwork (see §7) — raster sheet crops are not a rig and must not ship as one.

## 4. Color tokens

| Token | Hex | Use |
|---|---|---|
| cream/bg | `#FFF7EE` | app background |
| cream/card | `#FFFFFF` | cards |
| pink/primary | `#F78FB3` | Astrea, primary actions, hearts |
| pink/soft | `#FBDCE7` | Astrea bubbles, soft fills |
| rose/hair | `#D89A9E` | Astrea hair reference |
| lavender/primary | `#A78BDB` | Hito, secondary actions |
| lavender/soft | `#E4DCF7` | Hito bubbles, soft fills |
| powder/blue | `#9CC4E8` | info, movie, links |
| peach | `#FBC9A3` | warmth, warnings, tease |
| mint | `#B8E3C8` | success, synced |
| charcoal/text | `#3A3340` | primary text (warm charcoal, never pure black) |
| charcoal/muted | `#8A8194` | secondary text |
| gold/charm | `#E3B34E` | heart-star charm, rewards |
| night/cinema | `#2E2A4A` | Movie Date dark surface |

Rule: **not every screen is pink.** Home = cream; Chat = cream/pink/lavender; Movie = night lavender; Memories = peach/cream; Sulk = pink→lavender gradient that warms as affection rises.

## 5. Typography, spacing, shape

- Display/headings: elegant serif for emotional moments ("Astrea is sulking…", day counter) — e.g. Playfair Display / Fraunces class. Used sparingly.
- UI/body: rounded humanist sans — e.g. Nunito / Quicksand class; chat text must stay highly readable.
- Spacing scale: 4 / 8 / 12 / 16 / 24 / 32. Screen padding 20.
- Radius: cards 24, hero 28, buttons 999 (pill), bubbles 20 with 6 tail corner, chips 999.
- Shadows: soft, warm, low — `0 8px 24px rgba(58,51,64,0.08)`; never hard black.
- Icons: rounded line icons, 2px stroke, filled heart-star for active states.
- Buttons: primary = pink pill, white text; secondary = lavender soft fill; ghost = cream with charcoal text. Press = spring scale 0.96.

## 6. UI screens

Done in mockup batch 1 (`04-ui-home-sulk-chat-movie.webp`):
1. **Home** — orbit hero card with both characters, Day counter, each partner's emotional status chip, Our Space cards (Movie/Memories/Chat), bottom nav Home/Sulk/Chat/Movie/Us.
2. **Sulk (signature)** — sulking character large, partner small/worried, Affection Meter, actions Hug / Kiss / Tease / Apologize / Make Up, primary "Send a Hug". Meter + background warmth + expression change together as affection rises; at 100% → reconciliation animation (hug + heart burst).
3. **Chat** — cream/pink/lavender bubbles, expressive avatar reactions, heart reactions, sticker/expression row, pill input.
4. **Movie Date** — night-lavender cinema, pair watching together, synced badge, shared controls + progress, mini chat reactions.

Specified, mockups in batch 2:
5. **Couple showcase** — full-screen pair, orbit ring, names, day counter, tap character → poke reaction.
6. **Emotional status** — pick today's feeling; character expression + home chip update live for partner.
7. **Affection & reconciliation** — hug/kiss animations, heart-star reward, "made up" keepsake card.
8. **Memories** — peach/cream polaroid timeline, characters peeking from card edges.
9. **Customization** — outfit/accessory wardrobe per character, matching sets, preview on home hero.
10. **Profile & settings** — pair card, pairing status, notification/privacy, calm list design.

## 7. Animation preparation

Layer separation per character (production rig): `hair_back / body / outfit / arm_L / arm_R / head / face / eyes / brows / mouth / blush / hair_front / accessory`.
Recommended runtime: **Rive** (state machines for emotion) or Lottie for one-shot reactions; sprite sheets only for tiny reactions. No custom engine.

Core animation set: idle breathing (2.4s loop, ±2px), blink (every 2.8–4.5s, 120ms), eye glance toward partner, blush fade-in, pout, crossed-arms turn-away, stomp (sulk), jump (excited), hug (pair), sleeping (slow breath + Zzz), poke squash-and-stretch, heart burst on affection actions.

Motion principles: springy but soft (stiffness ~180, damping ~18); nothing linear; characters react within 150ms of a partner action; emotion transitions morph brows/mouth first, body second; reduce-motion setting calms idle loops.

## 8. Emotion system (product mapping)

States: `happy, angry, sulking, crying, blushing, shy, sleeping, excited, missing, hugging, neutral`.
Each state = expression asset + idle animation variant + status chip color + partner action suggestions. Sulk is a first-class state with its own screen and affection meter — not just a sticker.

## 9. Asset naming

`{character}_{pose|expression}_{variant}@{scale}.{ext}` — e.g. `hana_sulking_crossed-arms@3x.png`, `ren_idle_neutral@3x.png`, `pair_hugging_makeup@3x.png`, `ui_home_hero-orbit@3x.png`. Lowercase, hyphens inside names, underscores between fields. Source files keep layers (`.riv` / layered `.psd` / `.fig`); exports are transparent PNG/WebP.

## 10. QC checklist (run before finalizing any batch)

- [ ] Recognizable silhouettes; same characters in every image
- [ ] Cute, fashionable, mature — not childish
- [ ] Signature items present (star hairpin, lavender streak, headphones, heart-star)
- [ ] Palette balanced, not all pink; charcoal text readable
- [ ] Expressions readable at small size
- [ ] Screens feel like one app; characters integrated, not pasted
- [ ] Assets layered/transparent and animation-ready before production use

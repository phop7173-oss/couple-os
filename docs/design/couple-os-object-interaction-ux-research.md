# Couple OS object-interaction UX — research + chosen flow (2026-12-22)

Himura's direction: "Character actions for house object no longer on the tool bar and button. They go to that house object. When touch object button appear of what it can do. Change the UX now. Research first to get better UX."

## Research findings
- The Sims pie menu: clicking an object shows only the actions available for that object right now (guardian/check decides availability, e.g. sleep only at night, eat only when a dish exists, owner-only chair), and interaction slots define where the character stands and faces. Menu anchored at the object, not in a toolbar.
- Mobile touch: direct tap on the highlighted object (or one large contextual button) is the proven pattern; generous hit targets, safe-area clamping, prompt must not cover the character.
- Affordance/signifier (Norman): the numbered object labels are the signifiers; selection highlight + destination marker show intent. Progressive disclosure / contextual prompts at the moment of relevance beat permanent HUD buttons (recognition over recall, less clutter).
- One prompt at a time, stable position, cancel by tapping elsewhere; revalidate availability on arrival; never silently substitute another action.

## Chosen Couple OS flow
1. Toolbar/dock holds only character things: mode (Happy/Sulk/Sad), behaviours, social actions toward partner, rooms (camera), chat, More. No house-object actions and no room-feature buttons (Movie Date/Cooking/Sleep etc.) in toolbar or panels.
2. Tap a house object or its numbered label: object highlights, hero character walks to the correct approach spot (existing routing + preparation protocol), camera frames character + object. While walking, a small destination chip shows "Going to N · Object" with ✕ to cancel; tapping elsewhere cancels/retargets.
3. On arrival, action buttons appear in a small bubble anchored above the object/character (clamped to safe area, never covering faces): only actions available right now, icon + verb, primary first, max ~4, with ✕ close. Tap an action to perform it; tap outside to dismiss and stay.
4. Unavailable actions explain themselves instead of a wasted walk (e.g. tap bed in daytime → "Sleep · night only" bubble, no walk; partner's marked chair → "Hito's chair" note).
5. Shared actions keep per-person independence: choosing Movie Date / co-op Cook invites the partner; partner never auto-moves.
6. Numbered labels stay as signifiers; the selected object's label expands/highlights. First-use hint toast: "Tap an object — I'll walk there."
7. Revalidate at action tap and on arrival (mode gating, dish presence, night-only sleep, chair ownership, spot claimed).

# Refrigerator inventory + interaction research (2026-12-23)

Himura request: refrigerator inventory storing dishes and snacks; refine refrigerator animation/motion; research how refrigerators are used in games for realistic function + character action; avoid chair-style errors (passing through, improper motion); research inventory systems in similar games and apply the logic.

## What similar games do (reference only, no copied assets/UI)

- The Sims: refrigerator is where Sims take food/snacks from; from Sims 2: Seasons leftovers can be stored in the fridge to eat later. Fridge capacity/quality tiers exist; groceries are put away into the fridge. Interaction pattern: route to fridge front, open door, reach in, take/place item, close door.
- Stardew Valley: refrigerator = 36 storage slots like a chest, linked to cooking as an extension of inventory; ingredients in fridge count for recipes. Mini-Fridge adds another 36 slots. Stacking same item in one slot, fixed grid positions, organize/sort.

## Logic applied to Couple OS

Inventory:
- Slot grid (mobile-sized, e.g. 12 slots), each slot one item type with stack count; dishes and snacks stack by type.
- Store: carrying a cooked dish or snack, tap fridge -> walk to fridge front -> Store action puts it in a slot (merge stack if same type, else first empty slot; full = explain, no silent loss).
- Take: tap fridge -> inventory panel (small, never covering characters) -> tap item -> character opens door, reaches in, takes it into hand; count decrements, empty slot clears.
- Eat from fridge / take snack quick action; stored dish keeps owner/placed-by info consistent with dining rules (one dish = one person; stored for partner stays partner's unless shared snack).
- Snacks are quick items (no cooking): take -> eat 3s -> disappears, same eating rule as dishes.
- No spoilage punishment (couple-friendly, no guilt mechanics); maybe freshness label later only if Himura asks.

Refrigerator interaction animation (universal preparation, chair-error avoidance):
- Approach spot in front of fridge, outside door swing arc; door swing volume is a collider while opening/open — character never stands in it, never clips door/fridge body.
- Sequence: decide/look -> walk to approach spot facing fridge -> hand reaches handle (contact before door moves) -> door opens on hinge with ease-out + slight settle, interior light on, cold shelves/items visible -> reach in (arm + slight lean, head looks in) -> item appears in hand only at grab moment (or leaves hand at place moment inside) -> step back half-step -> push door closed with hand contact, soft seal settle, light off -> settle/step clear.
- Door never moves without hand contact; item never floats; character capsule stays outside fridge obstacle + door arc at all times (same both-sides collision masks as physics pass).
- If partner blocks approach spot/door arc: wait/repath to side spot, never push through partner or fridge.
- Cancel/interrupt: close door first, then leave; never walk away with door open or item half-transferred.

UI:
- Fridge label/bubble only on tap/choose (current rule); inventory panel small bottom/side sheet, grid of slots with icon + count, tap item = Take/Eat options; close by tapping outside.
- Waiting/progress uses the new small pill style, never big blocking circle.

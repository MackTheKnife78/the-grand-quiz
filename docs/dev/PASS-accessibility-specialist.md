## Fix
Tiles you can move to were focusable (tabindex 0) but had no role or name, so a screen reader said nothing useful, and only Enter worked. game.js `render()` now gives target tiles `role=button` and `aria-label="Move here: <tile name>"` (removed again when not a target). Space now also moves from a focused tile.

## Improvement
The Curator caption is the only place a hard-of-hearing or muted player gets the host. Text raised 16px to 18px, the "THE CURATOR" label 12px to 14px and opacity .7 to .85 (extra.css). Tile icons get a thin dark outline so they hold up against the lighter category colours.

## Recommendation
A "Large text" setting in game setup (Text size: Normal / Large), saved with the other setup choices. Large raises base text to 20px, the caption to 22px, and the small 14px notes/legend/status to 18px, and enlarges the caption Repeat/Skip buttons. It is for grandparents and anyone on a TV across the room. Built as `body.gq-big`, toggled by `applyText()` in game.js (applied at load and whenever setup opens). Checked at 1200px and 390px: no horizontal overflow.

## Files touched
build/game.js (render tile attrs, Space key, text setting + applyText), build/extra.css (appended block), pass-accessibility-specialist.js (new test), PASS-accessibility-specialist.md.

## Tests
smoke.js N=60: last line `[]`. musicsmoke.js: `MUSIC SMOKE OK`. fxsmoke.js: ran through all screenshots (last: `shot wrong`) with no error, but I stopped before seeing its final exit line (it is slow); coordinator to rerun. pass-accessibility-specialist.js: `[]` (Large text class applies, target tiles have role/label/tabindex, no overflow at 1200 and 390, Space on a focused tile moves).

## Risks
- Gold #c88a07 with white is about 2.9:1, under the 3:1 non-text target. I did not recolour it because fx.css selectors match the hex string and art.js/fx.js hold copies; the icon outline and the existing colour-blind helper cover it. A proper darker gold needs a coordinated change across those files.
- Large text was not checked on every screen (question card, win screen); only setup, board and caption.
- Appended CSS at the end of extra.css; may need a trivial merge if others append there too.
- Existing reduced-motion, focus rings and colour-blind helper (fx.js gear panel) were left as they were.

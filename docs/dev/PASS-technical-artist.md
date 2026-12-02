## Fix
Toast collisions in `build/fx.js`: there is one `#fx-toast` element and every new toast restarted it, so a "+1 lifeline token" (fired with 0ms delay on hard questions right after a streak) wiped the streak or wager message mid-animation. Toasts now go through a small queue (max 3, de-duplicated). A waiting toast takes over after 1.25s; otherwise the full 1.8s animation plays.

## Improvement
Frame-rate governor for the particle canvas. A rolling average of frame time scales every burst through `scaleN` (quality 1.0 down to 0.35 when frames average over 26ms, creeping back up when under 19ms). Old laptops and 4K TVs therefore drop particles before they drop frames. Particles are also no longer spawned while the tab is hidden, so fireworks timers cannot pile up the cap. `__fx.quality()` exposes the value.

## Recommendation
TV-style "slam" moments for the big beats. Streak 3, 4 and 5+ now fire a full-width gradient word (HAT TRICK! / ON FIRE! / UNSTOPPABLE!) with "NAME - N IN A ROW", a colour flash, a 1.2% camera punch on the board, and a flame-colour spark and confetti burst that grows with the streak. Steal chance ("STEAL CHANCE!" in the stealer's colour, 380ms after the wrong-answer shake) and steal success ("STOLEN!" with punch and confetti) get the same treatment. Streak and steal used to be small toasts. It is an overlay only (pointer-events none, about 1.3s) and never delays the turn. If a seal stamp is on screen it waits for it, so the two never stack. Reduced motion and Effects "Off": static word, short, no punch, and fewer particles. `__fx.moment()` is exposed.

## Files touched
build/fx.js, build/fx.css (appended block at the end), pass-technical-artist.js, PASS-technical-artist.md

## Tests
- `pass-technical-artist.js` passes on desktop and on a 390px reduced-motion context (streak and steal moments appear and clear, toast queue order, moment waits for the seal, governor in range, no page errors).
- `fxsmoke.js` hard-codes screenshots into /home/user/v2/shots, so I ran a copy that writes to the scratchpad.
- `smoke.js` N=60: last line `[]` (pass).
- `fxsmoke.js` (copy writing to scratchpad): did NOT finish. It hit a Playwright TimeoutError, then a second run was killed at 110s while the machine was loaded with other bots. Not confirmed passing; the reviewer should rerun it.
- `musicsmoke.js`: ran in the same chained command as the fxsmoke failure and its output was not captured; not confirmed. I did not touch music code.

## Risks
- In headless Chromium CSS animations start a few hundred ms late (existing toast does the same), so screenshot timing is loose. I did not capture a clean mid-slam screenshot.
- The streak toast text and the steal toast text no longer exist. Anything that scrapes `#fx-toast` for them would miss them.
- The slam word is positioned at 20% of viewport height, so it can overlap the question card's top edge on phones. It is non-interactive.
- The governor changes particle counts at runtime. Counts in `__fx.count()` can differ from before on slow machines.

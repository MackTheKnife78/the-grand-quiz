# The Grand Quiz: fresh-eyes QA review (dist/index.html)

Date: 2026-11-30. Reviewer: QA lead. No source files edited.

## Method and limits
- Playwright script (`/tmp/claude-0/-home-user/947e9936-5a3d-5017-98b0-a0142c683ac8/scratchpad/qa.js`): 3 players (Grandma, Leo as kid, Priya), host set to Full show, fonts routed to empty CSS. Speech was stubbed to take about 380 ms per word, so timings reflect a real host talking. Web Audio and media `start()`/`play()` calls were logged.
- The run was stopped early when the coordinator asked me to wrap up. Laptop (1280x800) screenshots are complete up to the first question result. The 1920x1080 and 390x844 runs were still going in the background, so I have no timing numbers yet. The laptop run spent most of its time waiting for `#contBtn` to become hittable, and that wait led to issue B1.
- I also read the code of build/fx.js, build/music.js and build/art.js, looking for overlapping behaviour.
- Screenshots: `/home/user/v2/shots/qa-laptop-*.png`. Some numbers appear twice because two runs wrote to the same folder. Each issue below cites a specific file.

---

## BLOCKER

### B1. On a laptop, Continue is below the fold and hidden behind the host caption bar
- Evidence: `shots/qa-laptop-18-question-mc-doneqov.png`, `shots/qa-laptop-17-answer-fx-6.png`
- Problem: once an answer resolves, the card grows. It adds the reveal line, "Did you know?", and the Ask-the-Table chart if that was used. At 1280x800 the Continue button ends up below the viewport, and the fixed `#cap` bar (Curator caption with Repeat and Skip) sits on top of the bottom of the card. A family on a sofa sees no way to go on, and nothing tells them to scroll inside the card. My harness's "Continue is clickable" check kept timing out on this screen.
- Confirmed by the completed run (added after hand-off). `#cap` is z-index 30 and `#qov` is z-index 20. At 1280x800, `document.elementFromPoint` on Continue returned `#capRep`, the caption bar's Repeat button, every time. The harness then failed to click Continue 14 times in a row (Playwright timed out after 5 s on each try) and never got past the first question, so with a mouse alone the game is stuck there. At 1920x1080 the same thing happened on a ladder question: Continue was off-screen, then covered by `#cap`. At 390x844 the ordinary multiple-choice flow was not blocked.
- Fix (build/extra.css + build/game.js `showQ`): make `.foot` with `#contBtn` `position:sticky; bottom:0` inside `#qcard`, with a solid background. Give `#qov .card` `max-height: calc(100vh - <cap height> - 24px)` and `padding-bottom` equal to the caption bar height. Or, while `#qov` is on, dock `#cap` inside or above the card. Also call `contBtn.focus({preventScroll:false})` / `scrollIntoView({block:'nearest'})` when the question is done.

## MAJOR

### M1. The "UP NEXT" turn banner covers the board and the duplicate turn label at the start of every turn
- Evidence: `shots/qa-laptop-05-board.png`
- Problem: a full-width red band shows "Grandma's turn" across the middle of the board. The hub's own "Grandma's turn" heading is visible half-hidden under it, so the same line appears twice and the two copies overlap. The banner can fire up to three times: from `gq:turn`, from the `check()` turn diff, and from the setup-closed "LET'S PLAY" observer. A 1200 ms gate is the only thing holding it back. The board status underneath still says "Tonight's contestants…", which is left over from the roll call.
- Fix (build/fx.js `showBanner` and its callers): drive the banner from `gq:turn` only and delete the turn branch in `check()` and the `sov` observer. Make the band shorter and place it over the header/top edge, not the board centre. Or hide the hub heading while `#fx-banner.go` is showing. In build/game.js `endIntro()`, reset `S.msg` to "Roll the die".

### M2. The caption bar is stale and out of step with the screen
- Evidence: `shots/qa-laptop-17-answer-fx-6.png` (answer already revealed in green while the caption still says "The question is loose. Leo, can you steal it?")
- Problem: the caption keeps showing the last spoken line until the next one starts. When a line is skipped or cut off, the text no longer matches what is on screen. Children who read the caption get told to steal a question that is already over.
- Fix (build/game.js `pick`/`resolve` path): call `skip()` or `capHide()` as soon as `S.q.done` becomes true, before the reveal line is queued. Set `cap(...)` from the reveal line immediately, without waiting for speech to start.

### M3. Effects fire twice from two systems: roll number, landing ring and card entrance
- Evidence: code (build/fx.js)
  - `rollNum`: called with no gate from `check()` (`o.phase==='roll'&&n.phase==='choose'`) and again from `gq:roll`, which is gated only against itself. Result: two `.fx-rollnum` spans, two clack sounds and two spark bursts on each roll.
  - `landFx`: called with no gate from `check()` (`moving -> !moving`) and again from `gq:move`. Result: a doubled ring and doubled sparks, and `fx-land` is restarted mid-animation.
  - Card entrance `fx-in`: restarted by `check()` (new `qi`), by the phase change to `level`/`wager`, and by `gq:question`. Only the last is gated. That is up to three restarts, which can show as a stutter.
  - Streak toast: `check()` uses `>=3` and `gq:streak` uses `>=2`. They share one gate, so the threshold the player sees depends on which fires first.
- Fix (build/fx.js): when the game emits `gq:*` events (it does, see `window.__poly.events`), turn off the DOM-diff duplicates. For example, set a flag on the first `gq:` event and, while it is set, have `check()` skip roll/land/turn/answer/seal. At minimum, put `gate('roll')` and `gate('land')` on both paths.

### M4. Settings are spread across three places with overlapping meanings
- Evidence: `shots/qa-laptop-02-setup-filled.png` (setup has Host / Voice / Sound effects), header "Host: on" button, `shots/qa-*-gear.png` (gear has effects mode, SFX volume, Music on/off and volume, colour-blind)
- Problem: "Sound effects: Off" in setup does not stop music. The gear only explains this in a small note. The header "Host: on" toggle quietly changes `F.host` to `off`/`bal` and loses a "Full show" or "Questions only" choice. The gear button sits bottom-left and overlaps the board's bottom-left tiles at 1280x800 (see `qa-laptop-05-board.png`). A parent hunting for "make it quieter" has to look in three places.
- Fix: put all audio controls (host on/style, voice, SFX on/volume, music on/volume) in one place, the gear panel, and have setup link to it. Make the header button open the gear instead of toggling the host. Files: build/game.js (setup + muteBtn handler), build/fx.js (gear), build/music.js (`ui()`).

### M5. The caption bar sits on top of board tiles and the How-to-play panel during play
- Evidence: `shots/qa-laptop-05-board.png` (bottom board row and right-hand "How to play" text are under `#cap`)
- Problem: the bottom row of the board path is partly covered. Players can't see the tiles they may need to choose in the `choose` phase. A covered tile may also not take a tap.
- Fix (build/extra.css): add bottom padding to `main` equal to the caption bar height (about 80px) while `#cap.on`, or move the caption into the board hub area on desktop.

## MINOR

### m1. Ask-the-Table bars are empty during the reveal drumroll, and the counts appear before the bars
- Evidence: `shots/qa-laptop-15-table-chart.png` (counts "1 / 1 / 0 / 0" with empty bars, about 300 ms after Done)
- Problem: `fx-bar-wait` hides the bars for about 0.9 s while the numbers are already showing, so the reveal gets spoiled.
- Fix (build/fx.js table reveal + fx.css): hide the `.tchart` counts with the same class during the wait, and fade them in with the bars.

### m2. After a reveal, wrong answers and the correct one read like a traffic light, and the chart repeats the same colour
- Evidence: `shots/qa-laptop-18-question-mc-doneqov.png`
- Problem: two solid red options, one green option and one faded option sit next to a pink vote chart in the category colour. Red bars, pink bars and red buttons all compete. The final red/green reveal has no colour-blind cue, and the CB helper only decorates seals and pawns.
- Fix (build/extra.css / fx.css): mark the correct answer with a check icon and wrong picks with a cross and the picker's name ("Grandma", "Leo"). Make the chart bars neutral or grey after the reveal.

### m3. Fonts come from Google Fonts, and offline the fallback is a serif (Times)
- Evidence: every `qa-laptop-*` shot: the question text, "The answer: Thriller." and "Did you know?" render in Times New Roman.
- Problem: a family playing from the .bat launcher without internet gets mixed serif and sans text. Every screenshot above shows this fallback. It looks unpolished, and the title marquee width changes.
- Fix (build/head.html + CSS): inline Fredoka/Nunito as base64 `@font-face` (subset), or set the fallback stacks to `system-ui, "Segoe UI", Roboto, sans-serif` and never a generic serif.

### m4. Roll-call sounds play twice per name
- Evidence: code. build/fx.js `screenIn('intro')` cues `call` on `gq:intro` with a `player`. The 400 ms poll (`rcOn`) also cues `call` when the `.rcp.on` highlight moves.
- Fix (build/fx.js): keep only one source. Remove the `cue('call',hl)` in the poll when `gq:intro` events have been seen.

### m5. A seal win stacks five things at once
- Evidence: code. Game sting (intercepted as `seal`), `sealCelebrate` overlay + `fx-thud` body shake + confetti, art.js `art-gold` chase on `gq:seal`, music switching from `finale` to `bed`, and the host's congratulations line, all within about 400 ms. The music only ducks to 25% and the SFX to 32%, and they are separate AudioContexts with separate compressors, so the summed level can clip on laptop speakers.
- Fix: in build/music.js, duck the music to 0 for about 2 s on `gq:seal`/`gq:win` and let the sting play alone. In build/game.js, delay the host's seal line until about 1.2 s after the sting.

### m6. fx.js and music.js rely on a fragile AudioContext monkey-patch
- Evidence: code. fx.js replaces `window.AudioContext` with a subclass that patches `createOscillator`. music.js gets its context through that subclass and then `delete`s the own-property to opt out. Load order matters, and if music.js ever loads first its oscillators are classified as game beeps.
- Fix: have game.js `tone()` emit a `gq:sfx` event with a name, and let fx.js voice it. Then remove the constructor patch entirely.

## POLISH

### p1. The header title marquee is cut off behind the question overlay
- Evidence: `shots/qa-laptop-17-answer-fx-6.png` ("The Grand Q…" cut off behind the card)
- Fix: dim the background more (`#qov` backdrop at least 70% opacity) so the half-visible chrome doesn't pull the eye. build/extra.css.

### p2. The difficulty pips next to the category name are tiny and unlabeled
- Evidence: `shots/qa-laptop-12-question-mcqov.png`
- Fix: the "Medium · Multiple choice" chip already says it, so drop the pips or make them about 2x bigger with a tooltip. build/game.js `showQ`.

### p3. The "Leo (stealing)" label is a small grey line above the question
- Evidence: `shots/qa-laptop-17-answer-fx-6.png`
- Fix: show the active answerer as a coloured pill in the player's colour at about 18px, with "STEAL!" styling. Sofa distance makes the current label unreadable. build/game.js `showQ`.

---

## Completed-run data (added after hand-off)
- Console errors and page errors: none at any of the three viewports.
- Screenshots: laptop 19, TV 47, phone 44, all in `shots/qa-{laptop,tv,phone}-*.png`. None of them were looked at after hand-off, so the TV and phone layouts have had no visual review.
- Page load: about 1.0 to 1.1 s. No horizontal overflow.
- Timing (TV/phone, host on Full with simulated speech):
  - Roll click to tiles choosable: 0.7 to 0.9 s.
  - Tile pick to landed: 0.5 to 1.8 s.
  - Question controls became clickable as soon as the question appeared.
  - Continue became clickable within 0 to 11 ms of the answer, except where B1 applies.
  - Overlays and animations never blocked input except the caption bar (B1).
- "TIMEOUT false" right after a first wrong pick is expected: it opens a steal and there is no Continue button yet. It is not a bug.

## Not yet verified (follow-ups)
- Visual review of the TV and phone screenshots.
- Whether B1 also hits the roll-call, table and closest-number screens at 390x844.
- Win/awards screen with fireworks, award stamps and the winner jingle all at once. I have not seen this yet in this run.
- Console errors: none were captured by the time the run was stopped. Treat this as unconfirmed.

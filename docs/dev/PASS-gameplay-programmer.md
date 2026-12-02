## Fix
Starting a new game or resuming a saved one while a die roll or token walk was still running let the old timers keep going. The old roll or walk finished against the NEW game: `land()` fired a question during the roll-call intro, `busy` could stick, and the new game's players could be moved. Fixed in `build/game.js`: `roll`/`move` now keep their timer ids, and a new `abortFlight()` clears roll, walk, landing and list timers and `busy`. `start()` and Continue-saved-game both call it.

## Improvement
Rapid-click and stale-button guards. `resolveTurn()` (double-click on Continue threw a TypeError on the already-cleared question), `judge()` and `lockGuesses()` now return if the question is missing or already done, so a double tap cannot double-count stats or tokens. Also: resuming a saved game that was in the middle of a Rapid List countdown reset the clock to a frozen "N seconds left" with no timer running. The timer now resets to the "Start 20 seconds" button on resume.

## Recommendation
Undo for a mis-tapped verdict. In Open mode and Rapid List the host taps "Got it right/wrong", and one wrong tap cost a seal or a turn with no way back on game night. Now, after a judged answer, an "Undo answer" button sits next to Continue. It restores a snapshot taken just before the verdict (tokens, stats and steals included) and shows the judge buttons again. It disappears once Continue is pressed, or on new game or resume. It is not offered for multiple-choice taps, because the correct answer is already revealed there. Built as `undoSnap` / `undoJudge()` in `build/game.js`.

## Files touched
- build/game.js
- pass-gameplay-programmer.js (new test)
- PASS-gameplay-programmer.md

## Tests
- `pass-gameplay-programmer.js` (390px viewport): restart mid-roll, restart mid-walk, double Continue, judge then undo then re-judge then Continue. Prints `[]`, and fails on the original game.js.
- musicsmoke.js: OK.
- smoke.js (N=60): last line `[]`.
- fxsmoke.js: times out near its end ("qov intercepts pointer events" in the phone-width section) with my change AND on the unmodified original, so it is a pre-existing failure, not caused by this pass. Everything before that point passed.

## Risks
- Undo restores via JSON snapshot, so `gq:answer` and any fx or sound already fired for the undone verdict are not retracted (effects only, no state).
- Undo does not cover multiple choice or closest-number, by design.
- Unrelated to my lane: on a 390px phone the host caption bar can cover the Start/Back buttons on the setup screen (Playwright could not click `#startBtn`). The UI/UX bot may want to check it.
- The machine is heavily loaded by parallel bots, so the long smoke tests are slow and can time out.

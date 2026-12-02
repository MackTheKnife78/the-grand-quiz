# The Grand Quiz

An original narrated trivia board game for family game nights: 2 to 6 players around one laptop (or a TV), six subjects, 2,402 checked questions, and a game-show host, "the Curator", whose voice is pre-recorded on the laptop.

The game is a single HTML file. Double-click `laptop/Play The Grand Quiz.bat` (Windows) or open `dist/index.html` in a browser.

## Layout
- `build/` sources: `game.js` (rules, host script, state), `fx.js` (effects and settings gear), `music.js` (WebAudio score), `art.js` (stage art), `head.html` / `body.html` / `*.css`. `build.py` assembles them with the question bank.
- `q/checked/` the question bank (`type|level|subtopic|question|answer|w1|w2|w3|fact`).
- `dist/index.html` the web build; `laptop/` the laptop build plus the recording script (`data/lines.tsv`, `data/lines-buddy.tsv`) and `tools/render.py`. Recorded audio stays on the laptop and is not in this repo.
- `docs/soundcheck/` proposed game-show music and effects, not installed yet. `docs/dev/` design notes and earlier review passes.
- Tests: Playwright scripts in the root and `tests/`.

## Quick-Fire Round (phones)
A second mode: everyone answers the same question on their own phone at once. One point per right answer; the fastest right answers break a tie. Start the game with `laptop/Play The Grand Quiz.bat`, then press **Quick-Fire Round** on the setup screen (or open `http://localhost:8777/quickfire.html`). Phones scan the QR code, type a name and play. Phones already on the board game follow the laptop between modes.
Files: `build/quickfire.html` (big screen), `build/quickfire-phone.html` (phone); host lines to record are in `laptop/data/lines-quickfire.tsv`. Test: `tests/quickfire-e2e.js`.

## Build and test
```
python3 build/build.py checked GEHASP          # dist/index.html
LAPTOP=1 python3 build/build.py checked GEHASP # laptop/index.html
./run-tests.sh                                 # every test, one after another
```

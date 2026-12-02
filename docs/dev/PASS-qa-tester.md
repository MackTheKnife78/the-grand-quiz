## Fix
No real bug found in the time available, so no code change was made. I did not invent one. Two of five full headless games finished (2 players, 3 seals, phone width, and 4 players, 4 seals, desktop, Classic rules). Both reached the win screen with no page errors, no stuck phase, no overflow, and the stats rows matched the player count. The other three (6 players with kids on phone, 3 players Hard/open on desktop, 5 players all kids on phone) had not finished when I was told to wrap up. They are unverified, not passing.

## Improvement
None shipped. The harness itself is the only addition.

## Recommendation
Add a full-game playthrough matrix test, pass-qa-tester.js. It plays whole games across player counts 2 to 6, lengths, difficulty, multiple choice vs open answers, Extras on/off, kid flags, and 390px vs 1280px viewports. It checks for page errors, stuck phases (the state signature does not change for 120 steps), clicks that only work with force, horizontal overflow and card width on the win screen, stats rows equal to players, and a finished game leaving a resumable save. It is not a quick test: games take several minutes each, so the five configs run in parallel. Set STEPS to cap each game and V=1 for progress.

## Files touched
- pass-qa-tester.js (new)
- PASS-qa-tester.md (new)

## Tests
- pass-qa-tester.js: 2 of 5 configs finished and won cleanly, 3 did not finish. The first sequential run hit my 900s timeout.
- smoke.js, fxsmoke.js and musicsmoke.js were NOT run by me (the coordinator is running them at merge). No game files changed, so they should be unaffected.

## Risks
- pass-qa-tester.js is slow and must not go into the quick suite. The "resumable save after win" check is untested because no completed run reported it. It could be a false positive if the game keeps phase "over" under a different value.
- The 3 unfinished configs, especially 6 players and the all-kids game, still need a run.

const BOTS=[];
// [role, group, verdict, [[title, what, impact, effort],...], sound]
BOTS.push(
["Creative director","Direction","The game is already a TV game show in everything you see and hear. Make it \"a primetime quiz show hosted by the Curator\" and keep the museum as light flavour.",[
 ["Write the identity down","The brief still pitches a museum guide, but the art has no museum in it: the emblem is a microphone and bow tie and only 33 recorded lines mention a museum. Update the pitch and keep those lines as flavour.","H","S"],
 ["Add swing to the menu music","The menu plays straight hi-hats with a square-wave melody, which sounds like a chiptune. Give it a shuffle and a vibraphone or muted-trumpet lead.","H","M"],
 ["Make the cues sound like one band","Board, thinking and winner music each use a different sound. Base them on one band so the whole night sounds like one show.","M","M"]],
 "The first five seconds should feel like the curtain going up: a drum roll into a cymbal crash and one bright brass hit, then a confident vamp that leaves room for \"Good evening\"."],
["Audio director","Sound","The current score is generic because it uses textbook chord loops, a chiptune lead, no swing and no band, and its tension cue is the stock modern quiz sound.",[
 ["Write for a house band","Use a 1970s studio big-band-funk band for the loud cues and a 1960s lounge combo under the voice: brass section with falls and shakes, walking bass, organ, clavinet, vibraphone, flute and a fuller drum kit.","H","L"],
 ["Give the music broadcast form","Add one-shot stings, bumpers and button endings. Today cues only crossfade and the winner music reuses the menu tune.","H","M"],
 ["Split the mix under the host","While the host talks, drop the melody instruments to silence and keep only a quiet rhythm section, with a cut around the speech band.","H","S"]],
 "Menu: straight funk with a brass and flute tune. Board: a swing combo. Thinking: a woodblock clock with no melody. Finale: timpani and low brass. Winner: a swing shout chorus that is not the menu tune."],
["Sound designer","Sound","The effects kit is well built but polite and app-like: soft bells everywhere, no buzzer, no audience and no lock-in sound.",[
 ["A real ding and buzzer","Right is two soft bells and wrong is a gentle \"uh-oh\". Use a bright ding and a flat buzzer, and stop them being turned down just as the host starts the reveal.","H","S"],
 ["Add an audience","One shared applause and \"aww\" voice made from noise, used on right answers, seals, the win and misses.","H","M"],
 ["Fill the two silent moments","Locking in an answer and the timer running out make no sound of their own. Add a lock-in thunk and a time's-up horn.","H","S"]],
 "Also: a bell run for seals, a vibraslap for lifelines, a timpani roll before the final question instead of over the host, and wheel-style ticks for Host's Choice."],
["Art director","Look","Judged from code: it is three looks stacked (a cream printed board, a pink and purple app skin, a theatre marquee), so it evokes no single era.",[
 ["Make the menu a title card","The marquee sits above the setup form and its lettering is a stretched fallback font. Draw the title as artwork on a full-stage card, with setup one press behind it.","H","M"],
 ["Stage the board as the big board","The board is cream paper with no link to the stage. Frame it with chasing bulbs and include it in the gold light chase so wins land on the centrepiece.","H","M"],
 ["One era, one palette","Magenta-to-purple gradients say mobile app and the curtains say theatre. Move to gold, tomato, teal and cream on warm brown.","M","S"]],
 "1970s daytime big-band funk. Lock the bulb chase and light wall to the beat of each cue, and never pulse the board, text or question card."],
["Accessibility specialist","Players","Reduced motion is handled well, but the standings strip is too small for a room and the Calm mode has gaps.",[
 ["Standings strip unreadable from the sofa","Names are 14px and cut at nine characters, Large text does not enlarge it, and whose turn it is shows by border colour alone.","H","S"],
 ["Calm mode misses some effects","The seal thud and the slam-word flash still play in Calm mode; only the system reduced-motion setting stops them.","M","S"],
 ["Add \"quiet while the host speaks\"","Music only dips to a quarter and effects to a third. Hard-of-hearing players need a stronger dip or a mute while he talks.","M","S"]],
 "Give each sting its own rhythm and an on-screen word so nothing depends on pitch alone, and keep lead lines out of the speech range while the host talks."],
["AI programmer","Code","The Curator has no brain yet, only shuffled lines and coin flips, but the game already sends the events a small state machine needs.",[
 ["A host \"director\"","Lines are picked at random and gated by an every-other-turn counter. One mood function (opening, level race, runaway, comeback, match point) would let the best line win the slot.","H","M"],
 ["Adaptive question draw","Questions ignore who is answering. Lean easier for a player two seals behind and harder for the leader, as a quieter catch-up.","M","S"],
 ["A computer \"house player\"","Possible for multiple choice only, with a hit rate per level. It also needs rules for levels, wagers and lifelines, so it is a large job.","M","L"]],
 "Feed the same mood to the music so it behaves like a live bandleader: a key lift at match point, a tense vamp when seals are tied, a brass stab on a lead change."],
["Analytics engineer","Production","Nothing is timed, no question is logged and everything is thrown away at game end, so there is no evidence to tune from after a game night.",[
 ["Keep a game-night log","Save game length, turn times and correct rates by type and subject on the laptop when a game ends.","H","S"],
 ["Log missed questions","Record each question and its verdict, steal and undo, so a broken or too-hard question shows up. Needs stable question ids.","H","M"],
 ["A \"last game report\" screen","An owner-only panel behind the gear: length against target, slowest question types, the ten most-missed questions.","M","M"]],
 "Log every volume change and mute with the cue that was playing. If most turn-downs happen during the thinking music, that cue is tiring the family."],
["Community manager","Players","The game explains its rules well but has nothing for returning players, nothing a first-timer can read in a minute, and no way to flag a bad question.",[
 ["Quick-start card and \"what's new\"","How to play is a 13-item list. Add a five-line card above it and a one-page what's new.","H","S"],
 ["Report a wrong question in-game","Add a \"Doesn't look right?\" button on the reveal that notes the question for the owner.","H","M"],
 ["Game-night feedback card","Four questions on the win screen: too slow or just right, favourite moment, any wrong question, music loud or quiet.","M","S"]],
 "After game night, ask: did the music add to the show or did you want to turn it down, and which cue did you notice most?"],
["DevOps engineer","Production","The folder is nearly ready for GitHub, but there is no split source, build step or smoke check, so every edit lands straight in the playable file.",[
 ["Split source and one-command build","Keep the five parts as separate files and have one script join them into the single game file.","H","M"],
 ["Smoke check before install","Build to a new file, check each script and the music cues, and only then copy it over the playable game.","H","M"],
 ["Keep the recorder safe","Keep audio out of git, publish clips as release downloads, and refuse to build while a recording is running.","M","S"]],
 "Deliver the new music as its own module with a version number and a one-line switch between old and new, so it can be rolled back."],
["Economy designer","Design","Lifeline tokens are plentiful for strong players and thin for weak ones, and the biggest source rewards whoever is already answering Hard questions.",[
 ["Close the free-lifeline loop","Using a lifeline on a Hard question still pays the Hard token, so the lifeline refunds itself.","H","S"],
 ["Make every token source consistent","Steal tokens are paid silently, and the streak token arrives on the fourth answer while the host celebrates the third.","M","S"],
 ["Turn overflow into a prize","Tokens earned at the cap of three vanish. Convert them into a joke \"Curator's Prize\" on the win screen, and let two tokens insure a wager.","M","M"]],
 "Three stings: a ding-ding when a token is won, a rising vamp while a wager is placed, and a prize-reveal flourish."],
["Engine programmer","Code","The music scheduler is sound for today's sparse cues but will glitch under a denser score.",[
 ["Late notes pile up","The scheduler looks only 0.2 seconds ahead, so a stall during fireworks plays several notes at once, and a hidden tab plays in bursts.","H","S"],
 ["Three audio engines with no shared clock","Music, effects and game beeps each run separately, so a sting can never land on the beat and their limiters add up.","H","M"],
 ["The cymbal crash is cut short","The noise source is one second long and not looped, so every crash stops dead early.","M","S"]],
 "Budget about 24 live oscillators, compute note times from the bar start, delay off-beats to about 64% for swing, and schedule stings on the next beat."],
["Game designer","Design","There is a show-style opening and ending, but the middle is one flat loop: turn 1 and turn 30 have the same stakes.",[
 ["Three rounds from the leader's seals","Announce Round 2 at the first seal and the Final Round at one seal from winning, with a slam word and host line. It adds no turns.","H","S"],
 ["Raise the stakes for everyone in the Final Round","Only the leader gets a finale today. Let a correct Hard answer count as a seal attempt for anyone two or more behind.","H","M"],
 ["Make the wager a real gamble","Offer any player on a seal square a Hard question for two seals, where a miss costs a seal they choose.","M","M"]],
 "Each round change needs a short brass-and-drum bumper, and the Final Round needs a tense vamp on everyone's turn."],
["Gameplay programmer","Code","The game tells the music about results (answer, seal, win) but almost nothing about the moments before them, so the score cannot build suspense.",[
 ["Add six anticipation events","Nothing is sent when the dice start rolling, a tile is landed on, a level is offered, a lifeline is used, a clue is shown or the list timer starts.","H","S"],
 ["Resuming wipes the music state","A game resumed on a winning-seal question plays the thinking music, not the finale.","M","S"],
 ["Steal events fire twice","A stolen question sends two answer events and a failed steal has none of its own.","M","S"]],
 "The timer and level hooks matter most: the 20-second clock with a final-five ramp and a \"choose your level\" riser cannot be scored today."],
["Lead programmer","Code","The four layers fail safely on their own, but they depend on each other in unwritten ways, so swapping one is only safe if the new one copies those quirks.",[
 ["Music scrapes the screen for its cues","It watches overlay class names and reads private game state. Any rename silently kills the music. Have the game announce screens, host talking and timer.","H","S"],
 ["The audio patch war","The effects layer rewires every audio engine to re-voice beeps and the music layer undoes it for itself. It only works in one load order.","H","M"],
 ["Three settings stores","Game, effects and music each parse their own saved settings. One shared accessor removes the duplication.","M","S"]],
 "A replacement must keep the same global, the five cue names, the same settings key, the dip and duck behaviour, its own audio engine, and load last."],
["Level designer","Design","The ring is perfectly regular, so it has no dead stretches but also no build-up and no landmarks.",[
 ["Put the stars on the corners","Only two seal squares sit on corners. Re-space the specials so all four corners are showpiece squares.","M","M"],
 ["Turn Free roll into a Spotlight round","Free roll just rolls again, which Easy answers already do. Make it an everyone-plays round with a token prize.","H","M"],
 ["Give each tile type its own landing","Every hop plays the same tick and every landing looks the same apart from colour.","H","S"]],
 "Hops as wheel-peg clicks that slow and rise toward the stop, a ding in each subject's own pitch, a brass stab for seals, a siren whoop for Spotlight."],
["Live ops designer","Production","Nothing carries over from one game night to the next except settings, so the game has no season yet.",[
 ["Champion board","Keep a local record of winners and show a season of about eight episodes with a returning champion.","H","S"],
 ["Themed episodes from subtopics","Every question already carries a subtopic, so a Kids' Night or Decades Night pack is a filter, with no new writing or recording.","H","M"],
 ["One special a month","A subtopic filter, one rule twist and about ten new host lines is a pace one owner can sustain.","M","S"]],
 "Keep one theme and re-dress it for specials: sleigh bells for a holiday episode, a key change and fanfare for a season final."],
["Localization lead","Players","The question bank is two dialects split by subject. Go American: it is nearly free in audio because spelling is silent.",[
 ["Fix the dialect seam","Places, Screen, History and Arts use British spelling and Science and Sports use American (83 British against 114 American). Normalising is a text-only edit with no re-recording.","M","S"],
 ["Dates and units are the only audible cost","About 15 questions say dates day-first. Keep metric units, because converting changes closest-number answers.","M","S"],
 ["Host lines can be translated, screen text cannot","Banter is keyed, but screen text and spoken sentences are built inline. A second language would need a string table first.","L","M"]],
 "\"American football\" appears 20 times beside \"soccer\" 19 times. A US host would say football and soccer, at a cost of about 20 re-recorded lines."],
["Narrative director","Direction","The host is a game-show emcee in structure but still talks like a museum guide, and has no sign-off, no break lines and no catchphrase.",[
 ["Emcee first, museum as the running bit","Lines like \"step right up to the display case\" clash with the stage. Keep the Curator as a stage name and the vault for seals as the one running bit.","H","M"],
 ["Give him a close and a signature","The show ends on the award line with no goodnight. Add one fixed opener and one fixed sign-off said every game.","H","S"],
 ["Voice the episode arc","Add a cold open, a midpoint standings recap, a final-stretch call and a goodnight. This needs new triggers as well as lines.","M","M"]],
 "An announcer-style line over the full theme, then a button sting and the host's welcome. On the win, he signs off over the winner music and it swells when he stops."],
["Network programmer","Code","The build makes no network requests at all, but three soft dependencies still degrade offline.",[
 ["The fallback voice picks online voices","It prefers \"Natural\" and Google voices, which go silent offline. Prefer voices installed on the laptop.","H","S"],
 ["Fonts are not shipped","Fredoka only loads if installed and Nunito has no rule, so most laptops show a different font. Embed both.","M","S"],
 ["Phones as buzzers need a local server","Not workable from a double-clicked file. A small server on the laptop would do it in about a week, as an optional extra.","M","L"]],
 "If phones ever join, they stay silent and the main screen plays every buzzer and sting."]
);

BOTS.push(
["Release manager","Production","Players cannot tell which copy they are playing and nothing marks a known-good build, so a bad edit on game-night afternoon has no named fallback.",[
 ["Visible version stamp","The file has a title and a save-format key but no version. Put one version line in a menu corner so the folder, online and GitHub copies can be told apart.","H","S"],
 ["Known-good tag and dated copy","After each successful game night, tag the version and copy the folder to a dated known-good folder. Add a three-lines-per-version changelog.","H","S"],
 ["Ten-minute \"game night ready\" check","Double-click the launcher, play one Quick game to the winner screen, hear all the music cues, check the music dips under the host and resume works.","M","S"]],
 "State in the readme and an audio credits note that all music and effects are original and synthesized in code, with no samples or third-party melodies."],
["Technical director","Code","Keep the score as real-time synthesis this month, plan an optional recorded music pack later, and fix silent audio failures before polishing the sound.",[
 ["Music engine: hybrid","Keep synthesis as the default and later add an optional recorded pack listed in a manifest, as the voice clips already are.","H","M"],
 ["Keep the single file","A build step breaks the no-build promise for a hobby game. Write down the contract between the script blocks instead.","M","S"],
 ["Add an audio recovery path","If the laptop sleeps or the TV cable is plugged in mid-game, music and effects can stay silent and nobody would know how to bring them back.","H","S"]],
 "Synthesis can deliver tight stings, bell runs, a ticking clock, key changes, walking bass and brass-like stabs. It cannot convincingly deliver a real horn section or a live drummer. Expect an affectionate homage."],
["UI programmer","Code","Sound controls are split across three places and three saved settings, so one setup switch silently controls two things and the host has no volume at all.",[
 ["One Sound panel","Effects on/off is in setup, effects volume in the gear, music in a block added to the gear, and host mute in the header. Use three matching rows: Host voice, Music, Effects.","H","M"],
 ["Cut the hidden link","Turning Sound effects off in setup also kills the music, until the music box is touched, after which it never follows again.","H","S"],
 ["Quiet mode and host volume","Add one Quiet mode button: music off, effects down, host unchanged, captions stay.","M","S"]],
 "A one-tap Quiet mode that drops the music but keeps the host, because a bigger score competing with him is what a family will want to stop fastest."],
["Producer","Production","Play the first real game night this week on the current build. The recording and new music can wait, because neither blocks play.",[
 ["The recording is stalled","The log stops at batch 60 with 3,389 clips left. Restart it overnight and freeze the spoken text while it runs.","H","S"],
 ["Game night is the real gate","Two real game nights were planned and none has happened. Only that answers whether narration makes it more fun and not slower.","H","S"],
 ["The brief has drifted","The game brief still says the George voice and 2,348 questions, while the build uses Buddy and 2,402.","M","S"]],
 "Approve the new music by ear on a preview page first. Only then should the build thread install it, outside the recording window."],
["Tools programmer","Code","The voice pipeline is well tooled, but questions and music have no owner-facing tool, and the changed-line fix is half built and off by default.",[
 ["Sound-check page","One page that plays every music cue and effect on demand, so audio is approved by ear without playing a game.","H","M"],
 ["Question-bank checker page","Counts by type and subject, duplicates, missing answers and rows that fail to parse across all 2,402 questions.","H","M"],
 ["Turn on stale-clip detection","A sidecar tool exists but only runs with a flag, and clips recorded before it are assumed current.","M","S"]],
 "A grid with a button per cue and per effect, a \"host talking\" switch to test ducking, Stop All, and old against new."],
["Technical artist","Look","Picture and sound are unlinked: no visual reads the music, and every light runs on a fixed clock that matches none of the tempos.",[
 ["Bulbs chase off-tempo","The marquee steps at 150 beats a minute while the cues run from 96 to 132. Set the chase from each cue's beat.","H","S"],
 ["Stage lights ignore cues","Dim the wall for thinking music, sweep a spotlight on a brass hit and flash on the win.","H","M"],
 ["Win effects will clash with a busier score","Fireworks fire every 520 ms against a different beat, and the music is dipped just as the lights peak.","M","M"]],
 "The score should announce its cue, each beat and each brass or timpani hit, so the lights can follow."],
["World builder","Direction","The script already has a small fiction (a museum, a vault, an archive), but nothing explains why a museum guide is on a TV stage.",[
 ["Say the premise once","The show is taped after closing time in the museum's Grand Hall. That is the \"Grand\". One opening line should say so.","H","S"],
 ["Name the band in the script","No host line mentions an audience or a band, so the music has no source in the show. Add a few bandleader call-outs.","H","M"],
 ["Finish the vault loop","Seals go back to the vault on a miss but never come out of it on a win.","M","S"]],
 "House band: Monty Plinth and the Late Admission Seven, a seven-piece squeezed between the display cases. That means small-combo swing with a marble-hall echo."],
["UX designer","Players","There is no show open: the game boots into a settings form and the theme starts by accident partway through it.",[
 ["The theme starts by accident","Music can only start on the first tap, so it begins mid-form. A returning family presses only Start and barely hears it.","H","S"],
 ["Start has no show-open hit","Pressing Start goes silently to the roll call, and the theme is ducked under the host for nearly all of its life.","H","M"],
 ["Roll call and hand-off are unscored","No hit as each contestant card lights, no button ending on \"Let's play!\", and a resumed game gets no opening at all.","M","M"]],
 "A low vamp from the first touch, a two-bar peak exactly on the Start press, then under the roll call, ending on a button at \"Let's play!\"."],
["Performance analyst","Code","Nothing here should hurt an old laptop. The only real cost is the number of audio parts created per note, which becomes the limit if the music gets richer.",[
 ["Per-note audio churn","Every note builds its own filter and oscillators. The busiest bar creates roughly 250 parts in two seconds.","M","M"],
 ["Timers that never stop","The 25 ms music timer runs all night even with music off, alongside two polling timers.","L","S"],
 ["Saving on every hop","Each square a token moves writes the whole game to storage. Save on phase changes instead.","L","S"]],
 "Keep to about 24 oscillators at once and under 150 new parts per bar, and give each band section one shared filter."],
["QA tester","Players","Typing in guess boxes is safe, but Enter and stray keys can still commit verdicts that cannot be undone.",[
 ["Three Enters award a point","In open-answer mode, focus moves from Show answer to Got it right to Continue, so Enter three times scores the question unjudged.","H","S"],
 ["Undo covers judged answers only","A mis-keyed multiple-choice answer or locked guess has no undo.","H","M"],
 ["Closest-number focus is on Lock","Enter locks empty guesses and typed digits go nowhere.","M","S"]],
 "From the back of the room, check every word of the host is clear over the music and that it swells back after he stops."],
["Writer","Direction","The stage says American game show, but about 80 recorded host clips still talk about plaques, statues and display cases.",[
 ["Right and wrong lines first","Nine clips heard on every question carry the museum: \"Somebody's been reading the plaques!\" could be \"Somebody did their homework!\"","H","S"],
 ["Turn call and seal call","\"Step right up to the display case!\" could be \"Step right up, the board is yours!\"","H","M"],
 ["Open and close","\"Every hall of the museum is open\" and \"The whole museum salutes you!\" are heard once per game and still say museum.","M","S"]],
 "Over the theme, every game: \"Six subjects, one champion... this is The Grand Quiz!\""],
["Security engineer","Code","No serious exposure for an offline family game. The real work is checking saves at load and tightening what goes to GitHub.",[
 ["Saved games are trusted at load","A stale or hand-edited save can crash the game on every launch, with no in-game way to clear it.","M","S"],
 ["The ignore list misses two things","The custom voice model file and the Claude settings folder are not excluded from GitHub, and one document carries a personal folder path.","M","S"],
 ["Saved colour is not escaped","Names are escaped but the saved player colour is not. Restore colours from the fixed list on load.","L","S"]],
 "Low risk in the audio layers: volumes are clamped and audio only loads from the clip list."]
);

BOTS.push(
["Systems designer","Design","The new rules are close to balanced on level choice, but the wager is near-automatic and catch-up barely works for two players.",[
 ["The wager is a no-brainer","The wager drops a Hard question to Easy, lifting the win chance from about 40% to 80%. Make it Medium so it is a real decision.","H","S"],
 ["Catch-up does nothing for two players","Catch-up fires once per leader seal and the steal has only one rival to choose. Fire it at a one-seal gap for two players.","M","S"],
 ["Minute estimates run low for 4 to 6 players","Estimated Quick 20/36/50 minutes for 2/4/6 players, Standard 30/53/74, Long 61/108/149. Raise the Quick and Long labels.","L","S"]],
 "Thinking music is heard about 30 seconds a turn and its 4-bar loop repeats roughly 200 times in a Standard game, so it should be 8 bars."],
["QA lead","Players","The music layer is sound in most states, but the winner fanfare is the weak spot and must be fixed before a new score goes in.",[
 ["The winner fanfare is swallowed","On a win the music is dipped to near silence for two seconds just as the fanfare starts, and the winning seal stacks two more dips.","H","S"],
 ["The fanfare can start mid-speech","It waits for a gap in the host's talking with no hold, so it can start between two lines and play quiet and muffled.","M","S"],
 ["Ducking has no failsafe","If a voice clip never ends, the music stays quiet and muffled until someone skips.","M","S"]],
 "New music passes only if every host word stays clear over it at default volume and no two cues are heard together."],
["Prototyper","Design","The turn-by-turn board is solid, but every question is one player at a time. The ideas worth a throwaway evening each are playing at the same time on one keyboard and a show-stopping ending.",[
 ["Buzz-in round","Each player gets one key. Test whether 2 to 6 people crowding one laptop can buzz fairly, and drop it if there is more than one dispute per five questions.","H","S"],
 ["Head-to-head final","The top two play first to three instead of the solo wager choice. Judge by whether the rest of the table watches or checks phones.","H","M"],
 ["Lightning round","One player, 60 seconds of rapid true or false. Under eight answers a minute feels slow.","M","S"]],
 "Put the same menu cue in a few different American game-show styles on one page and let the owner pick by ear before the full score is written."]
);

window.BOTS=BOTS;

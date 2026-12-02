# The Grand Quiz - music theory brief

Owner feedback: the synth score sounded "MIDI / compressed noise". This score replaces oscillators and white-noise
drums with **recorded instruments** (see [AUDIO-SOURCES.md](AUDIO-SOURCES.md)), arranged like a TV house band and
mixed naturally (room reverb, no compressor, no limiter). Every melody and progression is original; nothing quotes a
real game-show theme.

Each cue has one original theme and **three variants (A, B, C) that change key, tempo, feel and band**, so the
choice is about colour, not about different songs. Variant A of every cue is the default until the owner picks.

## House style (all cues)

- **Bright major keys for the show, minor only for suspense.** Brass keys (B flat, E flat, F, C) for the band,
  sharp keys (D, G) where strings and mallets lead because open strings ring there.
- **Jazz functional harmony.** ii-V-I turnarounds and secondary dominants (VI7 = V/ii) keep every 4 bars pulling
  forward; 6th and 9th chords instead of plain triads give the 1960s-70s TV studio sound.
- **Voicings.** Keyboards comp with rootless voicings (3-5-7-9, 3-13-7-9 on dominants) and smooth voice leading
  (each chord picks the inversion nearest the last). Brass harmonise long melody notes in four-way close, then
  drop-2-and-4 so trumpets and trombones each stay in their own register. Strings pad in spread triads.
- **Bass.** Walking upright bass (chord tone on 1, scale/chord tones in the middle, chromatic or 5th approach into
  the next root) for swing; two-feel (root and 5th with pickups) for laid-back beds and pop variants.
- **Drums.** Real kit samples: ride "ding, ding-da" pattern with hi-hat foot on 2 and 4, feathered bass drum,
  ghost-note snare comping, fills only at phrase ends; a shaker stands in for brushes. Pop variants: straight hats,
  cross-stick backbeat.
- **Humanising.** Swing eighths at about 62-67 % (triplet feel), timing spread of 3-12 ms per player, velocity
  variation (which also changes the sampled layer, i.e. the tone), section players a few cents apart.
- **Space for the host.** The bed and think cues keep melody sparse (4 bars on, 4 bars off) and are mastered 3-4 dB
  quieter; the game also ducks and low-passes the music whenever Jackpot Jack speaks.
- **Seamless loops.** Each loop is rendered three times back to back and the middle copy is kept, so reverb tails
  and ringing notes from the end of the loop are already inside its start. Files carry 0.15 s guard copies on both
  sides so the loop points survive MP3 encoder delay. Loops are whole phrases (8 or 16 bars).

Theme writing: the menu theme is built on a rising 3-5-6 motif (E-G-A in C) answered by a falling line, the
classic "question and answer" of a show tune; that motif returns in the bed (sparse vibes), in the finale (in
minor) and in the winner vamp, so the whole show sounds like one band.

## Cues

Roman numerals are relative to each variant's key. Loop length = bars of 4/4.

### Menu (title, roll call) - theme "Spotlight", 16 bars (A 8 + A' 8)
Progression: `I6 VI7 ii7 V7 | iii7 VI7 ii7 V7 | I6 VI7 ii7 V7 || I6 I7 IV6 #iv°7 | I/5 VI7 ii7 V7 | I6 ii7 V7`.
The A' section lifts through I7 to IV6 and the passing diminished #iv°7, the brightest moment, before a turnaround.

| | Key | Tempo / feel | Band | Why |
|---|---|---|---|---|
| A | B flat major | 138 swing | 2 trumpets, 2 trombones, tenor sax, piano, walking bass, kit | Brass home key: the classic shout-band game-show sound |
| B | F major | 126 swing | Piano trio: tune + block chords, walking bass, ride + shaker | Same tune, intimate and gentle |
| C | D major | 116 straight | Vibes, glockenspiel, harp arpeggios, strings, bass, light kit | Pop re-harmonisation (IV - iv6 borrowed colour), sunny 70s daytime TV |

### Bed (board play, loops under the host) - "Between Rounds", 16 bars
Progression: `Imaj7 vi7 ii7 V9 | iii7 VI7 ii7 V7sus-V7 | IVmaj7 iv6 iii7 VI7b9 | ii7 V7 I6 ii7-V7`.
Tune in bars 1-4 and 9-12 only, small answering fills in bars 6 and 14, the rest is groove: the host has room.

| | Key | Tempo / feel | Band | Why |
|---|---|---|---|---|
| A | F major | 100 light swing | Rhodes, vibes (soft mallets), bass in two, shaker "brushes", ride | Mellow 70s studio lounge that sits under speech |
| B | E flat major | 92 swing | Grand piano trio; bass in two, then walking for the second half | Warmer and slower; the lift comes from the bass, not volume |
| C | G major | 104 straight | Clarinet tune, flute fills, marimba 3+3+2 ostinato, pizzicato violins, bass, cross-stick | Woody and playful for kids, an even pulse |

### Think (question timer, loops) - 8 bars, sparse and tense but friendly
No drones or noise: suspense comes from ostinato, pedal points and descending bass lines. In the last 5 s of a
timed list question the game's own clock takes over and the music steps back (quieter, low-passed).

| | Key | Tempo | Progression | Band | Why |
|---|---|---|---|---|---|
| A | A minor | 96 | `i  i(maj7)  i7  i6  bVImaj7  iv7  V7sus  V7` (line cliche A-G#-G-F# in the bass) | Pizzicato string ostinato, woodblock tick-tock, cellos + double bass, high violins, glockenspiel | Chromatic descent builds tension; ticks read as a clock; V7 loops back to i |
| B | D dorian | 104 | `i7  ii7/i  i7  ii7/i  bVImaj7  bVII6  i7  V7sus-V7` | Marimba 3+3+2 ostinato, bass pedal on D, soft hats, vibes answers | Dorian's major 6th = curious puzzle, not fear |
| C | E minor | 90 | `i  i  iv  iv  bVImaj7  bVImaj7  V7sus  V7`, all over an E pedal | Staccato piano pulse, harp, low strings on E, clarinet line, muted triangle | Pedal point suspense; the clarinet line B-C-B-G-A-F#-D# rises and falls like a thought |

### Finale (final badge attempt, wager) - 8 bars, the big moment

| | Key | Tempo | Progression | Band | Why |
|---|---|---|---|---|---|
| A | D minor | 126 | `i  i  bVI/1  bVI/1  iv/1  iv/1  V7sus  V7b9` over a D pedal | Trumpet call (menu motif in minor), horns, tremolo violins, trombone + tuba ostinato, timpani, snare build, crash | Pedal + snare crescendo = "this is it"; b9 pulls hard back to i |
| B | C minor | 120 | `i  bVI  iv  V  i  bVI  bII  V7` | Spiccato strings ostinato, horn melody, timpani, cymbal swell into the loop | Film-chase drive; the Neapolitan bII lifts before V |
| C | G minor | 132 | `i  bII/1  i  bII/1  bVI  bVII  V7sus  V7` | Piano octaves, tom-toms + rim clicks, staccato trumpets, tuba, trumpet melody | Half-step rub and toms feel like a countdown |

### Winner - 2-bar fanfare (`I | IV V7`) then an 8-bar victory vamp that loops
The fanfare is its own file and the vamp starts sample-accurately on the next downbeat; the fanfare's held notes
ring over the hand-off.

| | Key | Tempo / feel | Vamp | Band | Why |
|---|---|---|---|---|---|
| A | C major | 132 swing | `I6 vi7 ii7 V7 I6 VI7 ii7 V7` | Brass fanfare + timpani, then trumpets, trombones, sax, glockenspiel, piano, walking bass, kit | A whole step above the B flat menu: a key change that says "we did it" |
| B | D major | 140 straight | `I vi IV V I vi IV V7` | Trumpet + violin fanfare, then xylophone + violins, brass off-beats, claps on 2 and 4, bass, kit | Rock'n'roll party changes; the family can clap along |
| C | E flat major | 126 shuffle | `I6 VI7 ii7 V7 I6 VI7 ii7-V7 I6-V7` | Horn fanfare + timpani, then tenor sax, brass punches, boogie piano, walking bass, kit | Warm, classy sax celebration |

## Mix and master
- Every sample is evened out first (loudest 100 ms RMS), then velocity sets level (up to 10-22 dB range per
  instrument) and picks the sampled dynamic layer.
- Balance "by numbers": each part's loudness (weighted to ignore deep bass) is set relative to the lead, e.g.
  lead 0 dB, section harmony -6, piano comping -11, bass -10, drums -6 for the big band.
- One generated stereo room impulse (RT60 1.5 s, highs decaying faster, early reflections) as a convolution
  reverb on a send; gentle high-pass per instrument to keep the low end clear.
- Master: gain trim only. Loops land at about -19 dBFS RMS (menu, winner), -20 (finale), -22 (bed), -23 (think),
  peaks always under -1 dBFS. No compressor, no limiter. The game plays them with a square-root volume curve so
  full volume never goes over 0 dBFS.

## Rebuilding
```
python3 -I tools/music/fetch_samples.py      # ~1.6 GB of samples into assets-src/samples/ (not committed)
python3 tools/music/render.py                # all 15 variants -> /home/user/musicpick/audio (MUSIC_OUT=...)
python3 tools/music/make_page.py             # sound-check page /home/user/musicpick/index.html
python3 tools/music/install.py menu:A bed:A think:A finale:A winner:A   # ship picks into build/music/
python3 build/build.py checked GEHASP         # embeds build/music/*.mp3 into dist/index.html
```

## Polish pass on the owner's picks (menu B2, bed A2, think A2, finale A2, winner A2)
The owner picked menu B, bed A, think A, finale A and winner A and asked for "cleaner and sharper". Same keys, tempos
and bands; `scores.py` `*_2` functions with `_polish()`:
- Room: RT60 1.5 s -> 0.8 s, pre-delay 12 -> 28 ms, darker tail, half the send level.
- EQ: 120 Hz high-pass on every non-bass part, -4 dB at 300 Hz (Q 1), +3 dB at 4 kHz and +2 dB shelf at 10 kHz on
  the melody only.
- Time and touch: timing/velocity jitter cut to 30 % (swing kept), harder accents, note release tails 55 %, bass
  notes 72 % long, drums choked shorter (kick 0.22 s, hats, shaker, ride 1.4 s).
- Arrangement clean-ups: menu B melody and left hand on separate buses, one supporting tone instead of two, thinner
  left hand below the tune; bed A vibes an octave up out of the Rhodes register, Rhodes lower and thinner; think A
  accented pizzicato downbeats, short double bass; finale A tremolo violins above the trumpet, two-note horns,
  punchier low brass; winner A sax doubling removed, lighter piano.
- Encoded at MP3 192 kbps (shipped set 3.0 MB).

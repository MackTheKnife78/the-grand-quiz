# Audio sources and licences (music)

The score is rendered offline from recorded instrument samples. Only the rendered MP3 files ship with the game
(`build/music/`, embedded into `dist/index.html`); the raw samples are downloaded by
`tools/music/fetch_samples.py` into `assets-src/samples/` and are **not** committed.

| Library | Used for | Licence | Source (raw files fetched from) |
|---|---|---|---|
| VS Chamber Orchestra: Community Edition (VSCO-2-CE), Versilian Studios; recorded by Sam Gossner and Simon Dalzell | Trumpet, trombone, French horn, tuba, violin/viola/cello sections (sustain, pizzicato, spiccato, tremolo), double bass pizzicato/spiccato, clarinet, flute, harp, marimba, xylophone, timpani | CC0 1.0 (public domain) | github.com/sgossner/VSCO-2-CE (master: samples, SFZ branch: mappings) |
| Versilian Community Sample Library (VCSL), Versilian Studios | Steinway B grand piano, vibraphone, glockenspiel, tenor saxophone, hi-hat, snare drum, bass drum, suspended cymbal (ride), clash cymbals, toms, triangle, shaker, claps, woodblock | CC0 1.0 (public domain) | github.com/sgossner/VCSL (samples), github.com/smpldsnds/sgossner-vcsl (SFZ mappings) |
| Otto Rubner double bass, played and mapped by D. Smolken | Upright (jazz) bass pizzicato | CC0 1.0 (repo LICENSE) | github.com/sfzinstruments/dsmolken.double-bass |
| jRhodes3d, 1977 Rhodes Mark I by Jeff Learman | Rhodes electric piano (bed A) | Samples CC BY 4.0 for redistribution; music made with it may be used freely (CC0) | github.com/sfzinstruments/jlearman.jRhodes3d |

Credit line used in the game (gear > Sound > Music) and on the sound-check page:
"Instrument samples: VS Chamber Orchestra CE and Versilian Community Sample Library (Versilian Studios),
D. Smolken double bass, jRhodes3d by Jeff Learman."

Not used: tonejs-instruments (CC BY 3.0; every instrument we needed was available as CC0 above), anything
"royalty free" from unknown sites. The room reverb is a generated impulse (no third-party audio). All melodies,
harmonies and arrangements are original to The Grand Quiz.

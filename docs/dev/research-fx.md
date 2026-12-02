# FX research notes (techniques only, no art/names/characters borrowed)

Live web search was not possible: the session's egress proxy refused search engines, Wikipedia and gamedeveloper.com (HTTP 403).
These notes come from prior knowledge. The URLs are the usual public references, but I could not open them this session, so treat them as unverified.

1. **Reveal is a beat, not an instant** (You Don't Know Jack, HQ Trivia). Answers lock in, then a short pause, then the reveal with a sound hit. The pause builds tension, and the hit pays it off. Applied here: the card flips in, the options stagger in, and a correct answer gets a confetti burst timed to the moment the green option appears.
   https://en.wikipedia.org/wiki/You_Don%27t_Know_Jack_(franchise) , https://en.wikipedia.org/wiki/HQ_Trivia
2. **Turn handover gets its own card** (Mario Party, Jackbox). A full-width banner names who is up next, so a room of players always knows whose turn it is. Applied: a player-coloured banner sweeps across with "Ana's turn".
   https://en.wikipedia.org/wiki/Mario_Party , https://www.jackboxgames.com/
3. **Each category has one colour, used everywhere** (Kahoot answer tiles, classic trivia wedges). The colour shows on the tile, the card header, the key badges, the burst particles and the seal badge, so players can read the state from across the room. Applied: the card header, option key badges, rim glow and particles all take the subject colour.
   https://kahoot.com/ , https://en.wikipedia.org/wiki/Kahoot!
4. **Big, chunky, high-contrast type with simple shapes** (Kahoot, Buzz!). TV-distance readability matters more than detail. Applied: bigger question and option text, thick option borders with a "pressable" bottom shadow, and a sticker-style title.
   https://en.wikipedia.org/wiki/Buzz!
5. **Squash and stretch on board movement** (Mario Party board phase). Each step hops, and the landing square flashes, so moves read clearly even at a glance. Applied: the pawn hops on every step and the landing tile gets a ring burst.
   https://en.wikipedia.org/wiki/Mario_Party
6. **Streaks and comebacks are shown on screen** (Kahoot answer streaks). A visible flame or counter makes momentum something the room can see and talk about. Applied: a CSS flame plus count next to the player's name, and a toast at 3 or more in a row.
   https://kahoot.com/
7. **The urgency of a countdown comes from colour and pulse, not just numbers** (game-show clocks). Applied: in the last 5 seconds the rapid-list timer bar turns red and throbs.
8. **Celebrations are short and skippable, and they don't block play** (Jackbox design practice). Applied: the seal stamp lasts about 2.2 s, all overlays ignore clicks, and fireworks only run while the win screen is open. Under reduced motion, particles drop to about 15% and the shakes, sweeps and fireworks loops are skipped.

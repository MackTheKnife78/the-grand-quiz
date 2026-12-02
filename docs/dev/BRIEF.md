# Polymath v2 question writing brief

You are writing new, ORIGINAL trivia questions for Polymath, a family board trivia game with a spoken host who reads every question aloud. Players are mixed ages (families with kids), so easy really means easy.

## Output format (strict)
One question per line, 9 pipe-separated fields, no header, no blank lines, no pipes inside fields:

type|level|subtopic|question|answer|w1|w2|w3|fact

- type: mc, tf, ladder, closest, first, odd, list
- level: 1 easy (~80% of adults know it), 2 medium (~55%), 3 hard (~30%)
- subtopic: one of the subject's subtopics listed in your task (exact text)
- fact: one true, interesting sentence (max 20 words) the host reads after the reveal. Do not just restate the answer.

Per type:
- mc: question; answer; w1 w2 w3 = three plausible wrong answers (similar length/kind to the answer, each under 6 words).
- tf: question is a plain statement WITHOUT "True or false" (the game adds it), e.g. "An octopus has three hearts."; answer = True or False (aim ~half False; False statements must be clearly false, not technicalities); w1-w3 empty.
- ladder: question = exactly 4 clues separated by " ~ " (space tilde space), hardest first, last clue nearly gives it away, each clue under 15 words, written in first person ("I ...") where natural; answer = the thing; w1-w3 = three plausible wrong answers (used in multiple-choice mode).
- closest: question asks for a number with a stable, well-documented answer (e.g. "How many keys are on a standard piano?"); answer = digits only (no commas; decimals ok); w1 = unit word or empty (e.g. keys, metres, years); w2 w3 empty. No populations, records or anything that changes.
- first: question = "Which came first: X or Y?" or "Which is older: X or Y?" or "Which is bigger/longer/taller: X or Y?"; answer = the correct item exactly as written in the question; w1 = the other item; w2 w3 empty. The gap must be clear and well documented.
- odd: question = a short prompt like "Odd one out: which doesn't belong?" (you may add a hint of the theme only if needed); answer = the odd item; w1-w3 = the three items that share a link; fact = explains the link and why the answer is odd.
- list: question = "Name as many ... as you can in 20 seconds."; answer = the complete list, comma-separated (3 to 12 items, closed set, uncontroversial); w1-w3 empty.

## Rules
- Written for the ear: question under 25 words, no "Which of these is NOT", no brackets or abbreviations the host would stumble on. Write years as digits (1969) – fine.
- Facts must be correct and timeless. No current champions, office holders, populations, rankings, "latest", records likely to be broken, or anything after 2015 that might still change.
- One unambiguous right answer. Wrong answers must be definitely wrong.
- Original wording. Do not copy questions from published quiz games or websites. No song lyrics or long quotes.
- No duplicates of existing questions (check the v1 list given) or of each other.
- Spread across all 8 subtopics (no subtopic over 15% of your lines) and across levels (roughly a third each level within each type).
- Kid-appropriate content.
- Write the file with your file tools; build it in a few appends if long. Validate at the end: every line must have exactly 9 fields (8 pipes). Run: awk -F'|' 'NF!=9' FILE   (should print nothing) and report counts per type and level.

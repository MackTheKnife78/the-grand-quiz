# Fact-check brief (independent checker)

You are the independent fact-checker for The Grand Quiz, a family trivia game with a spoken host. Another writer drafted these questions; assume nothing is right until you've checked it. Read /home/user/v2/BRIEF.md for the line format and rules.

Input: /home/user/v2/q/X.txt (new questions, 9 fields: type|level|subtopic|question|answer|w1|w2|w3|fact) and the subject's v1 questions in /home/user/v2/v1-questions.txt (format level|question|answer|w1|w2|w3; line range given in your task).

## Job 1: check every new line
For each line confirm, from your own knowledge (use web search via ToolSearch "select:WebSearch" for anything you are not highly confident about):
- The answer is correct and is the ONLY defensible answer; every wrong option is definitely wrong; tf statements are clearly true/false (no technicalities); first/closest answers are well documented; closest numbers are exact and stable; list answers are complete closed sets.
- The fact sentence is true.
- The level is plausible (1 ~80% of adults know it, 2 ~55%, 3 ~30%); adjust if clearly off.
- Format: exactly 9 fields; ladder has 4 clues separated by " ~ "; first answer matches the question wording exactly; closest answer is digits only.
- No time-sensitive content (current holders, records likely to change, populations), nothing unsuitable for kids.
Fix what can be fixed (reword, correct the answer, swap a bad wrong option, fix the fact). Delete lines that can't be made solid. Do not add new questions.

## Job 2: enrich the v1 questions
Convert each v1 line of your subject to the 9-field format as type mc: `mc|level||question|answer|w1|w2|w3|fact` (subtopic may be filled with the best-matching subtopic from the task), check its facts the same way (fix or drop errors), and write one true fact sentence (max 20 words) for each.

## Output
- /home/user/v2/q/checked/X.txt  (cleaned new lines)
- /home/user/v2/q/checked/X-v1.txt  (enriched v1 lines)
Validate: awk -F'|' 'NF!=9' on both prints nothing. Reply briefly: lines kept/fixed/deleted for each file, and the 5 most serious errors you found.

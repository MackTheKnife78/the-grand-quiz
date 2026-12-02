#!/bin/bash
# Runs every Playwright test serially (parallel runs overload small machines). Usage: ./run-tests.sh [test.js ...] (default list includes tests/*.js, e.g. tests/r3-*.js)
cd "$(dirname "$0")"; export GQ_ROOT="$PWD"
python3 build/build.py checked GEHASP >/dev/null || { echo BUILD FAILED; exit 1; }
# laptop copy too, so it never goes stale (smoke2.js tests it)
LAPTOP=1 python3 build/build.py checked GEHASP >/dev/null || { echo LAPTOP BUILD FAILED; exit 1; }
T=("$@"); [ ${#T[@]} -eq 0 ] && T=(smoke.js smoke2.js fxsmoke.js musicsmoke.js pass-gameplay-programmer.js pass-ui-programmer.js pass-accessibility-specialist.js pass-technical-artist.js pass-qa-tester.js r4qa.js $(ls tests/*.js 2>/dev/null))
fail=0
for t in "${T[@]}"; do
  out=$(timeout ${TEST_TIMEOUT:-1800} node "$t" 2>&1); rc=$?
  last=$(echo "$out" | tail -3 | tr '\n' ' ')
  if [ $rc -ne 0 ] || echo "$out" | grep -qE 'FAILED|ASSERT|Error:'; then echo "FAIL $t :: $last"; fail=1; else echo "ok   $t :: ${last:0:160}"; fi
done
exit $fail

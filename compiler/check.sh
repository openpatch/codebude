#!/bin/bash
# check.sh: the compiler gives the same JavaScript in Chromium and Firefox as on the JVM (after setup.sh)
cd "$(dirname "$0")"; mkdir -p build/numbers; cp test/programs/Main.java build/numbers/
java -Xss16m --limit-modules java.base -cp "$(tail -1 build/cp.txt)" jaja.compiler.Main build/sdk.zip ../packages/jaja/src/runtime.js build/numbers.mjs "" mixed Main build/numbers 2>/dev/null &
./jvm.sh build/jvm.mjs 2>/dev/null & ./examples.sh >/dev/null 2>&1 & wait
for b in chromium firefox; do (for k in NUMBERS EXAMPLES SCENES; do env $k=1 node test/browser.mjs $b 2>&1 | grep -E "JVM|COMPILED|WRONG|right|Error" | sort -u | sed "s/^/$b: /"; done) & done; wait

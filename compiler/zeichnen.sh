#!/bin/bash
# Compile and run the Zeichnen mit Java golden and host behavior tests.
set -e
cd "$(dirname "$0")"
B=build/zeichnen
rm -rf "$B"
mkdir -p "$B"
CP=$(tail -1 build/cp.txt)
compile() {
  java -Xss16m --limit-modules java.base -cp "$CP" jaja.compiler.Main \
    build/sdk.zip ../packages/jaja/src/runtime.js "$B/$1.mjs" \
    '!zeichnen.,turtle.,farbmanagment.,java.awt.,Color' \
    mixed Main,zeichnen.internal.ZeichnenHost,Color "$2" ../packages/zeichnen/java
}
compile golden ../packages/zeichnen/test/golden
compile behavior ../packages/zeichnen/test/behavior
node ../packages/zeichnen/test/golden.mjs "$B/golden.mjs" > "$B/golden.txt"
cmp ../packages/zeichnen/test/golden/expected.txt "$B/golden.txt"
node ../packages/zeichnen/test/host.mjs
node ../packages/zeichnen/test/behavior.mjs "$B/behavior.mjs"
echo "Zeichnen: golden output and behavior are ok"

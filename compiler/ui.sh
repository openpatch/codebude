#!/bin/bash
# Compile and run the ui library tests.
set -e
cd "$(dirname "$0")"
B=build/ui
rm -rf "$B"
mkdir -p "$B"
CP=$(tail -1 build/cp.txt)
compile() {
  java -Xss16m --limit-modules java.base -cp "$CP" jaja.compiler.Main \
    build/sdk.zip ../packages/jaja/src/runtime.js "$B/$1.mjs" \
    '!ui.' \
    mixed Main,ui.internal.UiHost "$2" ../packages/ui/java
}
compile behavior ../packages/ui/test/behavior
node ../packages/ui/test/host.mjs
node ../packages/ui/test/behavior.mjs "$B/behavior.mjs"
echo "ui: host and behavior are ok"

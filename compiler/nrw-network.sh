#!/bin/bash
# Compile the network tests against the same NRW sources that the IDE loads.
set -e
cd "$(dirname "$0")"
mkdir -p build/nrw
java -Xss16m --limit-modules java.base -cp "$(tail -1 build/cp.txt)" jaja.compiler.Main \
  build/sdk.zip ../packages/jaja/src/runtime.js build/nrw/network.mjs \
  '!nrw.' mixed Main ../packages/nrw/test/network ../packages/nrw/java
node ../packages/nrw/test/network.mjs build/nrw/network.mjs

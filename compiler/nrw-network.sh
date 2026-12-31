#!/bin/bash
# Compile the network tests against the same NRW sources that the IDE loads.
set -e
cd "$(dirname "$0")"
mkdir -p build/nrw
java -Xss16m --limit-modules java.base -cp "$(tail -1 build/cp.txt)" jaja.compiler.Main \
  build/sdk.zip ../packages/jaja/src/runtime.js build/nrw/network.mjs \
  '!nrw.' mixed Main ../packages/nrw/test/network ../packages/nrw/java
node ../packages/nrw/test/network.mjs build/nrw/network.mjs
node ../packages/nrw/test/classroom.mjs
java -Xss16m --limit-modules java.base -cp "$(tail -1 build/cp.txt)" jaja.compiler.Main \
  build/sdk.zip ../packages/jaja/src/runtime.js build/nrw/simulation.mjs \
  '!nrw.' mixed nrw.Main ../packages/nrw/test/simulation ../packages/nrw/java
node ../packages/nrw/test/simulation.mjs build/nrw/simulation.mjs
rm -rf build/nrw/race-classes
mkdir -p build/nrw/race-classes
javac -d build/nrw/race-classes ../packages/nrw/java/nrw/*.java ../packages/nrw/test/network/ServerRace.java
timeout 20s java -cp build/nrw/race-classes nrw.ServerRace

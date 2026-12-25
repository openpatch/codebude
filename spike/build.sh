#!/bin/bash
# build.sh <mixed|all> <out.js>
cd "$(dirname "$0")"
S=../../scratch-for-java
java -Xss16m $(cat compiler/flags) -cp out/compiler ToJs "$2" ../packages/jaja/src/runtime.js bench. "$1" spike.Harness,spike.SpikePlatform $S/core/src/main/java java

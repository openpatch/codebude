#!/bin/bash
# Runs Scratch's own PortableBehaviorChecks (copied to out/chk) in compiled JavaScript.
cd "$(dirname "$0")/out/chk" && java -Xss16m $(cat ../../compiler/flags) -cp ../compiler ToJs chk.mjs ../../../packages/jaja/src/runtime.js chk. mixed spike.Go,spike.SpikePlatform ../../../../scratch-for-java/core/src/main/java Go.java PortableBehaviorChecks.java ../../java/spike/SpikePlatform.java
node --input-type=module -e 'import "../../host/node.mjs"; const J = await import("'$PWD'/chk.mjs"); J.spike_SpikePlatform.install$(); J.spike_Go.run$();'

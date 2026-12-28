#!/bin/bash
# setup.sh: builds everything the tests need (JDK 25, scratch-for-java next to jaja or at SCRATCH_FOR_JAVA)
set -e; cd "$(dirname "$0")"; mkdir -p build/src/{parity,spike,org/openpatch/scratch/internal/window}
S="${SCRATCH_FOR_JAVA:-../../scratch-for-java}"
cp ../spike/features/parity/*.java "$S"/examples/src/main/java/parity/*.java build/src/parity/
cp ../spike/java/spike/SpikePlatform.java build/src/spike/; cp ../spike/features/window/*.java build/src/org/openpatch/scratch/internal/window/
[ build/sdk.zip -nt tools/Sdk.java ] || java tools/Sdk.java build/sdk.zip
./gradlew -q --console=plain printClasspath > build/cp.txt; ./gradlew -q --console=plain buildWasmGC; ./jvm.sh build/jvm.mjs

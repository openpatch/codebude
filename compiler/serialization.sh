#!/bin/bash
# Compare object streams on the JVM and Jaja after setup.sh.
set -eu
cd "$(dirname "$0")"
B=$(mktemp -d "$PWD/build/serialization.XXXXXXXX")
src="$PWD/test/programs/serialization"
java -Xss16m --limit-modules java.base -cp "$(tail -1 build/cp.txt)" jaja.compiler.Main \
  build/sdk.zip ../packages/jaja/src/runtime.js "$B/Serialization.mjs" "!none." mixed Serialization "$src"
cd "$B"
java "$src/Serialization.java" > jvm.txt
node --input-type=module > jaja.txt <<'JS'
import { Serialization } from "./Serialization.mjs";
Serialization.$clinit?.();
Serialization.main$String_A([]);
JS
diff -u jvm.txt jaja.txt

#!/bin/bash
# Compare the BigDecimal(double) constructor and Class.forName(String) against the JDK after setup.sh.
set -eu
cd "$(dirname "$0")"
B=$(mktemp -d "$PWD/build/constructors.XXXXXXXX")
src="$PWD/test/programs/constructors"
java -Xss16m --limit-modules java.base -cp "$(tail -1 build/cp.txt)" jaja.compiler.Main \
  build/sdk.zip ../packages/jaja/src/runtime.js "$B/Constructors.mjs" "!none." mixed Constructors "$src"
cd "$B"
java "$src/Constructors.java" > jvm.txt
node --input-type=module > jaja.txt <<'JS'
import { Constructors } from "./Constructors.mjs";
Constructors.$clinit?.();
Constructors.main$String_A([]);
JS
diff -u jvm.txt jaja.txt

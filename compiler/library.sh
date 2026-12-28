#!/bin/bash
# Compare the supported library calls against the JDK after setup.sh.
set -eu
cd "$(dirname "$0")"
B=$(mktemp -d "$PWD/build/library.XXXXXXXX")
src="$PWD/test/programs/library"
java -Xss16m --limit-modules java.base -cp "$(tail -1 build/cp.txt)" jaja.compiler.Main \
  build/sdk.zip ../packages/jaja/src/runtime.js "$B/Library.mjs" "!none." mixed probe.Library "$src"
cd "$B"
javac -d . "$src/probe/Library.java"
printf 'end=!\n' > probe/messages.properties
printf 'hello=Grüße\n' > probe/messages_de.properties
java probe.Library > jvm.txt
node --input-type=module > jaja.txt <<'JS'
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const resources = new Map(["probe/messages.properties", "probe/messages_de.properties"].map(p => [p, readFileSync(p)]));
let text;
globalThis.$N = { resources, out: console.log, clipboard: { read: () => text, write: s => text = s } };
const { probe_Library } = await import("./Library.mjs");
probe_Library.$clinit?.();
probe_Library.main$String_A(["system"]);
assert.equal(text, "seed");
JS
diff -u jvm.txt jaja.txt

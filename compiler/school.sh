#!/bin/bash
# school.sh: typical school programs print the same in Jaja (on Node) as on the JVM
cd "$(dirname "$0")"; mkdir -p build/school; java -Duser.language=en -Duser.language.format=en -Duser.country.format=US test/programs/school/School.java > build/school/jvm.txt
java -Xss16m --limit-modules java.base -cp "$(tail -1 build/cp.txt)" jaja.compiler.Main build/sdk.zip ../packages/jaja/src/runtime.js build/school/school.mjs School mixed School test/programs/school 2>&1 | grep -v "^classes"
printf 'export const $get=n=>eval(n);' >> build/school/school.mjs; node test/school.mjs

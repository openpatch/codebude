#!/bin/bash
# language.sh: names that clash with JavaScript, collections that change in a loop, generic classes, and exceptions print the same in Jaja (on Node) as on the JVM
# A main without public is package-private: its name ends in $k$.
cd "$(dirname "$0")"; B=build/language; mkdir -p $B; jobs=()
for p in language/Names language/Concurrent generics/Generics; do ( d=${p%/*} c=${p#*/}
  java -Duser.language=en test/programs/$p.java 2>/dev/null > $B/$c.jvm.txt &
  java -Xss16m --limit-modules java.base -cp "$(tail -1 build/cp.txt)" jaja.compiler.Main build/sdk.zip ../packages/jaja/src/runtime.js $B/$c.mjs "!none." mixed $c test/programs/$d 2>&1 | grep -v "^classes"
  echo "globalThis.\$N={resources:new Map(),images:new Map(),out:s=>console.log(s),err:s=>console.log(s),write:(k,s)=>process.stdout.write(s)};const J=await import('./$c.mjs');J.$c.\$clinit?.();const M=J.$c;M.main\$String_A?M.main\$String_A([]):M.main\$?M.main\$():(o=>(o.main\$??o.main\$\$k\$).call(o))(new M()['\$init\$\$c\$$c']());" > $B/$c.run.mjs; node $B/$c.run.mjs > $B/$c.jaja.txt 2>&1; wait
  if diff $B/$c.jvm.txt $B/$c.jaja.txt; then echo "$c: the same as on the JVM"; else echo "$c: DIFFERENT"; exit 1; fi ) & jobs+=($!); done
failed=0; for j in "${jobs[@]}"; do wait "$j" || failed=1; done; exit $failed

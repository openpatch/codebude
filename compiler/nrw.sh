#!/bin/bash
# nrw.sh [folder with the official Abitur classes]: random calls on Jaja's NRW classes give the same on the JVM, in Jaja (on Node), and with the official classes
cd "$(dirname "$0")"; O=${1:-../../hyperbook-informatik/archives/spielwerkstatt}; B=build/nrw; mkdir -p $B/official; T=test/programs/nrw/Nrw.java
( if [ -f "$O/List.java" ]; then sed '/^import nrw/d' $T > $B/official/Nrw.java; for c in Stack Queue List BinaryTree BinarySearchTree ComparableContent Vertex Edge Graph; do cp "$O/$c.java" $B/official/; done; javac -nowarn -d $B/oc $B/official/*.java 2>/dev/null; java -cp $B/oc Nrw > $B/official.txt 2>&1; fi ) &
( javac -d $B/c $T ../packages/nrw/java/nrw/*.java; java -cp $B/c Nrw > $B/jvm.txt 2>&1 ) &
( java -Xss16m --limit-modules java.base -cp "$(tail -1 build/cp.txt)" jaja.compiler.Main build/sdk.zip ../packages/jaja/src/runtime.js $B/nrw.mjs Nrw mixed Nrw test/programs/nrw ../packages/nrw/java 2>&1 | grep -v "^classes"
  echo 'globalThis.$N={resources:new Map(),images:new Map(),out:s=>console.log(s),err:s=>console.log(s)};const J=await import("./nrw.mjs");J.Nrw.$clinit?.();J.Nrw.main$String_A([]);' > $B/run.mjs; node $B/run.mjs > $B/jaja.txt 2>&1 ) &
wait; echo "$(wc -c < $B/jvm.txt) characters"
cmp $B/jvm.txt $B/jaja.txt && echo "NRW: Jaja the same as the JVM"; [ -f $B/official.txt ] && diff $B/official.txt $B/jvm.txt > $B/diff.txt && echo "NRW: the same as the official classes"; head -6 $B/diff.txt 2>/dev/null | cut -c1-260

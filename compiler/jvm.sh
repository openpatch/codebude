#!/bin/bash
# jvm.sh <out.js> : Scratch, extensions and test programs with Jaja's compiler on the JVM
cd "$(dirname "$0")"; S="${SCRATCH_FOR_JAVA:-../../scratch-for-java}"; X=org.openpatch.scratch
java -Xss16m --limit-modules java.base -cp "$(tail -1 build/cp.txt)" jaja.compiler.Main build/sdk.zip ../packages/jaja/src/runtime.js "$1" parity. mixed \
  parity.Drive,parity.Interact,parity.Live,spike.SpikePlatform,$X.tiled.TiledExtension,$X.ui.UiExtension,$X.drawing.DrawingExtension,$X.actions.ActionsExtension,$X.gamepad.GamepadExtension \
  $S/core/src/main/java $S/extensions/{tiled,ui,drawing,actions,gamepad,save}/src/main/java build/src

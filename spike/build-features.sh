#!/bin/bash
cd "$(dirname "$0")"; mkdir -p out/f/out; cd out/f; S=../../../../scratch-for-java
X=org.openpatch.scratch
java -Xss16m --limit-modules java.base -cp "$(tail -1 ../../../compiler/build/cp.txt)" jaja.compiler.Main ../../../compiler/build/sdk.zip ../../../packages/jaja/src/runtime.js scratch.mjs parity. mixed parity.Drive,parity.Interact,parity.Live,spike.SpikePlatform,$X.tiled.TiledExtension,$X.ui.UiExtension,$X.drawing.DrawingExtension,$X.actions.ActionsExtension,$X.gamepad.GamepadExtension \
  $S/core/src/main/java $S/extensions/{tiled,ui,drawing,actions,gamepad,save}/src/main/java $S/examples/src/main/java/parity ../../features/parity ../../features/window ../../java/spike/SpikePlatform.java

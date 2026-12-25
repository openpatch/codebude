# Jaja

A Java runner in JavaScript, without an IDE. Learner programs are standard Java with the usual imports.
javac itself (as WebAssembly) checks them, so errors are Java's own messages; our generator writes the JavaScript.
Scratch for Java is not ported: its own Java source is compiled along with the program.

## Try it

    node playground/server.mjs                 # http://127.0.0.1:4180/

The page has an editor, the examples, Scratch for Java's demos and reference, the Spielwerkstatt, breakpoints,
single steps, and JUnit tests. It needs `../scratch-for-java` and, for the Spielwerkstatt, `../hyperbook-informatik`.
Build the compiler first if `compiler/build` is missing: `compiler/setup.sh`, then `./gradlew classes buildWasmGC` in `compiler/`.

## Parts

- `compiler/`: javac and our generator (`ToJs.java`) as WebAssembly. It started from
  [teavm-javac](https://github.com/konsoletyper/teavm-javac) (Apache 2.0 file headers). Design: [docs/compiler-plan.md](docs/compiler-plan.md).
- `spike/runtime/runtime.js`: the part of Java's library that programs may use, and the debugger hooks.
- `libraries/`: Java source packages. `junit` (a subset of JUnit 5) and `nrw` (`import nrw.*;`: List, Stack, Queue,
  BinaryTree, BinarySearchTree, Graph; no DatabaseConnector). Both are written for Jaja.
- `playground/`: the test page. Files that programs write stay in the browser (localStorage).

## Checks

| Command | What it compares |
|---|---|
| `compiler/check.sh` | the compiler in Chromium and Firefox with the one on the JVM |
| `compiler/school.sh`, `language.sh` | output of typical programs with the JVM's |
| `compiler/nrw.sh` | random calls on the NRW classes with the JVM and with the official classes |
| `playground/test.mjs`, `firefox.mjs` | the page, used like a person does |
| `playground/sweep.mjs [part] [parts]` | runs all examples briefly and lists those that stop (`ONLY=`, `FROM=`) |
| `playground/try.mjs <example or file> [ms] [picture.png]` | one program |
| `spike/host/features.mjs`, `interact.mjs`, `live.mjs` | drawing, simulated and real input (after `spike/build-features.sh`) |

## Limits

- Scratch is compiled with every run: about 1.4 s. Compiling libraries ahead of time is the next step.
- Learner code called from Java's own library, e.g. a lambda in `list.forEach`, cannot be paused.
- `Thread` works by taking turns; only the common classes of `java.util`, `java.io`, `java.nio.file` and `java.time` are there.
  The page names missing ones before the program starts.
- Not working: the recorder extension, writing PNG files, own mouse cursors, full screen, `DatabaseConnector`.

# The experiment this started from

It needs `../scratch-for-java` (and `../online-ide` for playwright and option B) next to it.

    cd spike
    ./compile.sh && ./build.sh mixed out/scratch.mjs
    node host/server.mjs                       # demo with debugger: http://127.0.0.1:4173/
    node host/speed.mjs out/scratch.mjs pausable move:1000 collide:300
    node host/compare.mjs A move:100           # or B: the online-ide's version

## Results (Radeon 780M, headless Chromium, drawing included)

Script time per game step, 60 steps per second reached in every row:

| Scene | A | B |
|---|---|---|
| 100 moving sprites | 1.0 ms | 1.0 ms |
| 300 moving sprites | 2.1 ms | 1.8 ms |
| 100 sprites checking collisions | 2.1 ms | 1.7 ms |
| 1000 / 4000 moving sprites (A only) | 3.8 / 11 ms | |

- 300 sprites after 600 frames: positions and directions equal the JVM's bit for bit (JVM with StrictMath sin/cos).
- Pausable code costs 2-19 % when only the paths to learner code are pausable, 3-5 times when everything is.
- Plain learner code is 3-50 times slower than the JVM; pausable another 1.4-15 times (recursion is worst).
- Size: 520 kB, 92 kB gzip, without fonts and images.
- Scratch's PortableBehaviorChecks pass. All 460 example programs and the extensions compile, but were not run.

## Shaders, Tiled, UI and input

    ./build-features.sh                        # core + tiled, ui, drawing, actions, gamepad, save
    node host/features.mjs                     # 38 scenes against the desktop's frames
    node host/live.mjs                         # real key, mouse and wheel events in the browser

`features.mjs` needs the desktop's frames of `features/parity/FeatureProbe.java` in `out/desk/feature`
(run it under xvfb like scratch-for-java's `visual-parity.sh`).

- 23 scenes of VisualProbe and 15 new ones: no pixel differs by more than 15 of 255 (all but one scene: at most 4).
- The input script `Interact.java` (simulated input) prints the same text on the JVM and in JavaScript.
- 855 kB, 149 kB gzip, including the test programs.

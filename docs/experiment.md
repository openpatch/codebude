# The experiment this started from

Its programs are no longer in the repository. The last commit with the folder `spike/` is `4ae34f5`:
`git worktree add ../codebude-spike 4ae34f5` brings it back. The scenes that the compiler is still tested with
are in `compiler/test/scenes/`.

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

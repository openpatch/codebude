<img src="packages/ide/app/logo.svg" alt="" width="96">

# Codebude

The programming environment for schools in the browser: Java with Scratch for Java, Python, websites, SQL and Typst.

**https://codebude.openpatch.org/** · [full-page IDE](https://codebude.openpatch.org/app/) · [embedded IDE](https://codebude.openpatch.org/#embedded)

This repository holds two things: **Codebude**, the IDE with its app and the server for schools, and **Jaja**
(**Ja**va in **Ja**vaScript), which runs Java for it and works alone, too, with its libraries `jaja-scratch`, `jaja-nrw` and `jaja-junit`.

Learner programs are standard Java with the usual imports.
javac itself (as WebAssembly) checks them, so errors are Java's own messages; our generator writes the JavaScript.
Scratch for Java is not ported: its own Java source is compiled along with the program.

## Packages

| Package | |
|---|---|
| [`packages/jaja`](packages/jaja) | `@openpatch/jaja`: compiles, runs and debugs programs; no user interface, no libraries |
| [`packages/ide`](packages/ide) | `@openpatch/codebude-ide`: `<codebude-ide>`, an IDE to put into any web page; `app/` is the full-page app around it |
| `packages/scratch` | `@openpatch/jaja-scratch`: Scratch for Java |
| `packages/nrw` | `@openpatch/jaja-nrw`: `import nrw.*;` List, Stack, Queue, BinaryTree, BinarySearchTree, Graph; no DatabaseConnector |
| `packages/junit` | `@openpatch/jaja-junit`: a subset of JUnit 5 |
| `packages/python` | Python for the IDE: [Pyodide](https://pyodide.org) in a worker, with input, turtle, pygame, matplotlib, tests and a debugger |
| `packages/sql` | SQL for the IDE: SQLite ([sql.js](https://sql.js.org)) |
| `packages/typst` | Typst for the IDE ([typst.ts](https://github.com/Myriad-Dreamin/typst.ts)), with PDF |
| [`packages/server`](packages/server) | a server for schools: accounts, classes, tasks, submissions; needs only Node |

A library is loaded only when a program uses it. None of the packages is on npm yet.

## Try it

    npm install
    npm start                                  # builds packages/*/dist, then http://127.0.0.1:4180/

The page is `<codebude-ide>` with examples: Scratch for Java's demos and reference, and the Spielwerkstatt.
The first build downloads Python's libraries and Typst's fonts (about 60 MB, `scripts/downloads.mjs`, checked by their SHA-256).
Building needs `../scratch-for-java`; the Spielwerkstatt needs `../hyperbook-informatik`.
Build the compiler first if `compiler/build` is missing: `compiler/setup.sh` (JDK 25).
The server also has the app at `/app/` and, after `node scripts/site.mjs`, the website at `/site/`.

## Parts

- `compiler/`: javac and our generator (`ToJs.java`) as WebAssembly. It started from
  [teavm-javac](https://github.com/konsoletyper/teavm-javac) (Apache 2.0 file headers). Design: [docs/compiler-plan.md](docs/compiler-plan.md).
- `packages/jaja/src/runtime.js`: the part of Java's library that programs may use, and the debugger hooks.
- `packages/*/java`: the Java sources of the libraries; NRW and JUnit are written for Jaja.
- `scripts/build.mjs`: puts the packages together.
- `site/` and `scripts/site.mjs`: the website. `.github/workflows/pages.yml` publishes it with every push to `main`;
  a tag `v…` makes a release with `dist-embedded.zip`, the IDE's folder.
- [docs/roadmap.md](docs/roadmap.md): what comes next.
- `playground/`: the test page and scripts that use it.

## Checks

| Command | What it compares |
|---|---|
| `compiler/check.sh` | the compiler in Chromium and Firefox with the one on the JVM |
| `compiler/school.sh`, `language.sh` | output of typical programs with the JVM's |
| `compiler/nrw.sh` | random calls on the NRW classes with the JVM and with the official classes |
| `playground/ide-test.mjs` | the IDE element: files, errors, imports, saving, embedding |
| `playground/types-test.mjs [folder] [part]` | the app with all types of projects: start page, menus, every example, links, archives |
| `playground/python-test.mjs`, `sql-test.mjs`, `typst-test.mjs`, `web-test.mjs` `[folder or -] [part]` | each type by itself: running, errors, completion, debugger, what programs must not reach |
| `playground/types-browsers.mjs firefox \| webkit` | all types in Firefox and in WebKit (`xvfb-run -a`) |
| `playground/school-types-test.mjs [folder]` | all types on the server for schools: security rules, gallery, a task in Python |
| `playground/projects-test.mjs`, `site-test.mjs`, `export-test.mjs`, `unit-test-test.mjs`, `context-test.mjs`, `help-test.mjs` | versions, folders, working offline; the website; exported games; written tests; menus of files; completion and explanations |
| `playground/designer-test.mjs [figures \| stage \| program] [folder]`, `playground/stage-code-test.mjs` | the stage designer: with the mouse; how it reads and changes Java |
| `playground/rename-test.mjs` | renaming classes, methods and variables everywhere |
| `playground/school-api-test.mjs`, `playground/school-test.mjs` | the server for schools: its rules, and the app with a teacher and a student |
| `playground/gallery-test.mjs [folder]` | the gallery: asking, accepting, studios, playing |
| `playground/input-test.mjs [webkit]` | programs that wait for typed input |
| `playground/sb3-test.mjs [file.sb3 …]` | the import from Scratch, or these projects |
| `playground/edit-test.mjs [picture \| layers \| sound \| map \| more] [folder]` | the editors, used with mouse and keys |
| `playground/webkit.mjs` | both layouts in WebKit, Safari's engine (`xvfb-run -a`) |
| `playground/firefox-mouse.mjs` | a real mouse in Firefox: double clicks in the diagrams, dragging blocks |
| `playground/test.mjs`, `firefox.mjs` | the page, used like a person does |
| `playground/sweep.mjs [part] [parts]` | runs all examples briefly and lists those that stop (`ONLY=`, `FROM=`) |
| `playground/try.mjs <example or file> [ms] [picture.png]` | one program |
| `spike/host/features.mjs`, `interact.mjs`, `live.mjs` | drawing, simulated and real input (after `spike/build-features.sh`) |

## Limits

- Scratch is compiled with every run: about 1.4 s. Compiling libraries ahead of time is the next step.
- Learner code called from Java's own library, e.g. a lambda in `list.forEach`, cannot be paused.
- `Thread` works by taking turns; only the common classes of `java.util`, `java.io`, `java.nio.file` and `java.time` are there.
  The IDE names missing ones before the program starts.
- Not working: the recorder extension, writing PNG files, own mouse cursors, `Window.useFullScreen()` (the button, Alt+Enter and `setFullScreen` do work), `DatabaseConnector`.

## License

GPLv2 with the Classpath Exception, see [LICENSE](LICENSE): programs that Codebude compiles, and pages that embed it, may have any license.
Parts by others: [THIRD-PARTY.md](THIRD-PARTY.md).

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

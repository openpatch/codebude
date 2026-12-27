# Working on Codebude

    npm install
    npm start                                  # builds packages/*/dist, then http://127.0.0.1:4180/

The page is `<codebude-ide>` with examples: Scratch for Java's demos and reference, and the Spielwerkstatt.
The first build downloads Python's libraries, Typst's fonts, OpenSCAD and PythonSCAD (about 80 MB, `scripts/downloads.mjs`, checked by their SHA-256).
Building needs `../scratch-for-java`; the Spielwerkstatt needs `../hyperbook-informatik`.
Build the compiler first if `compiler/build` is missing: `compiler/setup.sh` (JDK 25).
The server also has the app at `/app/` and, after `node scripts/site.mjs`, the website at `/site/`.

## Parts

- `compiler/`: javac and our generator (`ToJs.java`) as WebAssembly. It started from
  [teavm-javac](https://github.com/konsoletyper/teavm-javac) (Apache 2.0 file headers). Design: [compiler-plan.md](compiler-plan.md).
- `packages/jaja/src/runtime.js`: the part of Java's library that programs may use, and the debugger hooks.
- `packages/*/java`: the Java sources of the libraries; NRW and JUnit are written for Jaja.
- `platform/server/src/server/` contains the Node server. The server and offline worker share page routes in `src/shared/`.
- `platform/server/src/web/` contains the React and TypeScript browser app. Run `npm run typecheck` to check the TypeScript sources.
- `npm run build` checks types, bundles the browser app with Vite and the embeddable IDE with esbuild, then assembles the standalone app in `packages/ide/dist/app` and the deployable server in `platform/server/dist`.
- After building, run `npm run dev -- --data ./data` to watch the server and app. Refresh the browser after the rebuild. The platform tests live in `platform/server/tests/`.
- `site/` and `scripts/site.mjs`: the documentation. Its app links point to `https://codebude.openpatch.org/`; it does not contain a copy of the app. [Deploy](../.github/workflows/deploy.yml) publishes it on pushes to `main` and manual runs.
- `scripts/deploy-server.sh`: updates just the Codebude app on a shared PM2 host. See the [Caddy and PM2 guide](../platform/server/deploy/README.md).
- [roadmap.md](roadmap.md): what comes next.
- `playground/`: the test page and scripts that use it.

## Checks

| Command | What it compares |
|---|---|
| `compiler/check.sh` | the compiler in Chromium and Firefox with the one on the JVM |
| `compiler/school.sh`, `language.sh` | output of typical programs with the JVM's |
| `compiler/nrw.sh` | random calls on the NRW classes with the JVM and with the official classes |
| `playground/ide-test.mjs` | the IDE element: files, errors, imports, saving, embedding |
| `playground/types-test.mjs [folder] [part]` | the app with all types of projects: start page, menus, every example, links, archives |
| `playground/compare-test.mjs [folder or -] [part] <type>` | drawings beside their templates, for `python`, `p5`, `web`, `openscad`, `pythonscad` or `scratch` |
| `playground/python-test.mjs`, `sql-test.mjs`, `typst-test.mjs`, `web-test.mjs`, `p5-test.mjs`, `openscad-test.mjs`, `pythonscad-test.mjs` `[folder or -] [part]` | each type by itself: running, errors, completion, debugger, what programs must not reach |
| `playground/foreign-test.mjs [folder]` | the element on a page of another server: all types, what readers may do with files, packages, starting by itself |
| `playground/memory-test.mjs` | a program started again and again: the page lets go of the earlier ones |
| `playground/ev3-test.mjs [folder or -] [part]` | robots: the compiler against what LEGO's own interpreter did (`ev3/lego.json`), the simulation, a pretended EV3 at USB and Bluetooth, the blocks |
| `playground/ev3/lego.sh <ev3sources> <program>`, `playground/ev3/compare.mjs <program> [how many]` | builds LEGO's interpreter for a PC and compares random programs with it (needs `gcc -m32`) |
| `playground/types-browsers.mjs firefox \| webkit` | all types in Firefox and in WebKit (`xvfb-run -a`) |
| `platform/server/tests/school-types-test.mjs [folder]` | all types on the server for schools: security rules, gallery, a task in Python |
| `playground/projects-test.mjs`, `site-test.mjs`, `export-test.mjs`, `unit-test-test.mjs`, `context-test.mjs`, `help-test.mjs` | versions, folders, working offline; the website; exported games; written tests; menus of files; completion and explanations |
| `playground/stage-test.mjs` | what a game asks the browser for: saving pictures, copy and paste, its own mouse pointer |
| `playground/designer-test.mjs [figures \| stage \| program] [folder]`, `playground/stage-code-test.mjs` | the stage designer: with the mouse; how it reads and changes Java |
| `playground/rename-test.mjs` | renaming classes, methods and variables everywhere |
| `platform/server/tests/school-api-test.mjs`, `platform/server/tests/school-test.mjs` | the server for schools: its rules, and the app with a teacher and a student |
| `platform/server/tests/gallery-test.mjs [folder]` | the gallery: the studio of the class, deciding who sees a project, studios, playing |
| `platform/server/tests/library-api-test.mjs`, `platform/server/tests/library-test.mjs [folder]` | the task library of teachers: with the real git, and in the browser |
| `platform/server/tests/live-test.mjs [folder]` | the solution of a task beside what students get, and the live view while a class works |
| `platform/server/tests/front-test.mjs [folder]` | the server without an account: front page, projects in the browser, logging in, taking projects along |
| `playground/input-test.mjs [webkit]` | programs that wait for typed input |
| `playground/sb3-test.mjs [file.sb3 …]` | the import from Scratch, or these projects |
| `playground/edit-test.mjs [picture \| layers \| sound \| map \| more] [folder]` | the editors, used with mouse and keys |
| `playground/webkit.mjs` | both layouts in WebKit, Safari's engine (`xvfb-run -a`) |
| `playground/firefox-mouse.mjs` | a real mouse in Firefox: double clicks in the diagrams, dragging blocks |
| `playground/test.mjs`, `firefox.mjs` | the page, used like a person does |
| `playground/sweep.mjs [part] [parts]` | runs all examples briefly and lists those that stop (`ONLY=`, `FROM=`) |
| `playground/try.mjs <example or file> [ms] [picture.png]` | one program |
| `spike/host/features.mjs`, `interact.mjs`, `live.mjs` | drawing, simulated and real input (after `spike/build-features.sh`) |

Jaja began as [an experiment](experiment.md); its programs are in `spike/`.

## Releasing

[Deploy](../.github/workflows/deploy.yml) and [Publish release](../.github/workflows/pages.yml) both run
[Build and test](../.github/workflows/build.yml). Update the Scratch for Java checkout pin there when changing
the library. The commit must be available on GitHub. Both workflows use the same build and test commands.

1. For a new npm version, run `npm run set-version 0.2.0` with the intended version and commit the changes.
2. Push `main` and verify the Deploy run. Pages and the PM2 server consume artifacts from that build.
   An unset `DEPLOY_PATH` skips the server. A manual Deploy run on `main` repeats the build and deployment.
3. Tag the verified commit, for example `git tag v0.2.0 <commit>`, then `git push origin v0.2.0`.
   The tag publishes `dist-embedded.zip`, `codebude-server.tar.gz` and the server container on GHCR.
   Tag builds leave the running PM2 server alone.
4. For Hyperbook, publish the embedded archive from the GitHub release to the CDN and verify it before
   updating the Hyperbook runtime pin.

The tag also publishes npm packages when the repository variable `NPM_PUBLISH` is `true`.
For that, each package names this repository and the workflow `pages.yml` as its trusted publisher on npmjs.com (Settings → Trusted Publisher, `npm publish` allowed).
That is only possible for packages that exist, and lapses if nothing is published within two days.

By hand, for the first release or without the variable:

    npm run build
    node playground/npm-test.mjs && node playground/npm-test.mjs dev   # installed in an empty project with Vite: a program of each type
    npm run publish-npm -- --dry-run
    npm run publish-npm                                               # asks for the second factor; can be repeated

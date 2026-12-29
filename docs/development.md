# Working on Codebude

    pnpm install
    pnpm start                                   # builds packages/*/dist, then http://127.0.0.1:4180/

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
- `platform/server/src/server/` contains the Node server; its routes are in `api/`, one file for each area. The server and offline worker share page routes in `src/shared/`.
- `platform/server/src/web/` contains the React and TypeScript browser app. Run `pnpm typecheck` to check the TypeScript sources and the JavaScript of the server.
- `pnpm build` checks types, bundles the browser app with Vite and the embeddable IDE with esbuild, then assembles the standalone app in `packages/ide/dist/app` and the deployable server in `platform/server/dist`.
- After building, run `pnpm dev -- --data ./data` to watch the server and app. Refresh the browser after the rebuild. The platform tests live in `platform/server/tests/`.
- `site/` and `scripts/site.mjs`: the documentation. Its app links point to `https://codebude.openpatch.org/`; it does not contain a copy of the app. [Deploy](../.github/workflows/deploy.yml) publishes it on pushes to `main` and manual runs.
- `scripts/deploy-server.sh`: updates just the Codebude app on a shared PM2 host. See the [Caddy and PM2 guide](../platform/server/deploy/README.md).
- [roadmap.md](roadmap.md): what comes next.
- `playground/`: the test page and scripts that use it.

## Checks

    pnpm lint
    pnpm typecheck
    pnpm test                    # after `pnpm build` and `node scripts/site.mjs`: all suites below that need nothing else
    pnpm test python school-api  # only these

`pnpm test` runs up to three suites at a time (`JOBS=1` for one after the other) and fails if one of them does.
CI runs the same command. The checks of the compiler, `gameboy-test`, `npm-test` and `deploy-test.sh` need more and are started by themselves.

| Command | What it compares |
|---|---|
| `compiler/check.sh` | the compiler in Chromium and Firefox with the one on the JVM |
| `compiler/school.sh`, `language.sh` | output of typical programs with the JVM's |
| `compiler/nrw.sh` | random calls on the NRW classes with the JVM and with the official classes |
| `playground/ide-test.mjs` | the IDE element: files, errors, imports, saving, embedding |
| `playground/tutorial-test.mjs [folder or -]` | `tutorial.md` as a card with steps, in a page and in the app |
| `playground/types-test.mjs [folder] [part]` | the app with all types of projects: start page, menus, every example, links, archives |
| `playground/phone-test.mjs [folder or -] [part]` | all types on a phone, as a full page and beside other content: one part at a time, on its side code and stage beside each other, step by step, the drawer of blocks; the program is seen, the editor has room, nothing covers anything |
| `playground/panels-test.mjs [folder or -] [part]` | what each type has around the editor: panels, exports, file tree; what a page leaves out; the memory of the mini PC as a panel |
| `playground/compare-test.mjs [folder or -] [part] <type>` | drawings beside their templates, for `python`, `p5`, `web`, `openscad`, `pythonscad` or `scratch` |
| `playground/python-test.mjs`, `sql-test.mjs`, `typst-test.mjs`, `web-test.mjs`, `p5-test.mjs`, `openscad-test.mjs`, `pythonscad-test.mjs` `[folder or -] [part]` | each type by itself: running, errors, completion, debugger, what programs must not reach |
| `playground/foreign-test.mjs [folder]` | the element on a page of another server: all types, what readers may do with files, packages, starting by itself |
| `playground/memory-test.mjs` | a program started again and again: the page lets go of the earlier ones |
| `playground/ev3-test.mjs [folder or -] [part]` | robots: the compiler against what LEGO's own interpreter did (`ev3/lego.json`), the simulation, a pretended EV3 at USB and Bluetooth, the blocks |
| `playground/assembler-machine-test.mjs` | the assembler and the mini PC without a browser: every command, mistakes, the examples |
| `playground/assembler-test.mjs [folder or -] [part]` | the mini PC in the IDE: screen, registers, memory, debugger, input, keys, comparing |
| `playground/gameboy-test.mjs [programs] [seed]` | the player for the Game Boy in the emulator PyBoy: random programs do the same there as on the mini PC, and Snake can be played. Needs `uv`; run it after `scripts/gameboy.mjs` |
| `playground/calliope-test.mjs [folder or -] [part]` | the Calliope mini: every block of MakeCode drawn and compiled, `.hex` files and back, the simulator, a pretended Calliope at USB (DAPLink and J-Link), the editor |
| `playground/blockflow-test.mjs [folder or -] [part]` | sprites and blocks: playing, editing blocks, costumes, renaming, `.sb3` files |
| `playground/cli-test.mjs` | the command line: `codebude assets`, with git and without |
| `playground/asset-library-test.mjs` | the asset library in projects of all types, and the tool that lists a folder |
| `platform/server/tests/collections-test.mjs` | collections of assets: rights, tasks, space, the import, folders changed on the disk, and backups |
| `platform/server/tests/assets-git-test.mjs` | collections of assets with git: push, pull, what is refused |
| `platform/server/tests/assets-test.mjs` | the folder with costumes and sounds that a server offers |
| `playground/svg-test.mjs [folder or -] [part]` | the editor for drawings (SVG): drawing, changing, groups, points, and what files by strangers may not do |
| `playground/ev3/lego.sh <ev3sources> <program>`, `playground/ev3/compare.mjs <program> [how many]` | builds LEGO's interpreter for a PC and compares random programs with it (needs `gcc -m32`) |
| `playground/types-browsers.mjs firefox \| webkit` | all types in Firefox and in WebKit (`xvfb-run -a`) |
| `platform/server/tests/school-types-test.mjs [folder]` | all types on the server for schools: security rules, gallery, a task in Python |
| `playground/projects-test.mjs`, `site-test.mjs`, `export-test.mjs`, `unit-test-test.mjs`, `context-test.mjs`, `help-test.mjs` | versions, folders, working offline; the website; exported games; written tests; menus of files; completion and explanations |
| `playground/stage-test.mjs` | what a game asks the browser for: saving pictures, copy and paste, its own mouse pointer |
| `playground/designer-test.mjs [figures \| stage \| program] [folder]`, `playground/stage-code-test.mjs` | the stage designer: with the mouse; how it reads and changes Java |
| `playground/rename-test.mjs` | renaming classes, methods and variables everywhere |
| `platform/server/tests/school-api-test.mjs`, `platform/server/tests/school-test.mjs` | the server for schools: its rules, and the app with a teacher and a student |
| `platform/server/tests/storage-test.mjs` | how the server keeps contents: pictures once, older data, quota, tidying, backups, the copy before an update |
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

Jaja began as [an experiment](experiment.md).

## Releasing

[Releasing](../.github/workflows/changeset-version.yml) runs on every push to `main` and uses
[Changesets](https://github.com/changesets/changesets). A changeset file in `.changeset/` says what a release
changes and which packages it moves; the workflow opens a "Version Packages" pull request that bumps the
versions and writes the changelogs, and merging that pull request publishes.
[Deploy](../.github/workflows/deploy.yml) still builds, tests and deploys every push to `main` on its own.
Update the Scratch for Java checkout pin in both workflows when changing the library.

1. Describe the change in a changeset file (or run `pnpm changeset` to be asked), for example
   `.changeset/embedded-ide-tabs.md`:

       ---
       "@code-bude/ide": minor
       "@code-bude/jaja": minor
       ---

       What the release changes, as words for the changelog.

   List the packages whose code changed. `patch`, `minor` and `major` set the bump.
   `@code-bude/ide` and `@code-bude/server` are a fixed group (see `.changeset/config.json`): they always
   share one version, so the release tag matches the IDE in `dist-embedded.zip`. A changeset for either
   one bumps both; you only list the one whose code changed.
2. Push `main` and verify both runs. The release run opens the Version Packages pull request; review the
   version bumps and changelogs and merge it. An unset `DEPLOY_PATH` skips the server deployment.
3. The merge publishes: the npm packages, the GitHub release `v<version>` with `dist-embedded.zip` and
   `codebude-server.tar.gz`, and the server container on GHCR.
4. Wait for the `publish-cdn` job to pass before updating the Hyperbook runtime pin. It checks the
   GitHub digest of `dist-embedded.zip`, publishes the runtime under
   `https://cdn.openpatch.org/codebude/v<version>/include/` and verifies the public files,
   checksums, MIME types, CORS and immutable caching.

The CDN job uses the Actions secret `CLOUDFLARE_R2_CDN` with object read and write access to the
`cdn` bucket and the variable or secret `CLOUDFLARE_ACCOUNT_ID`. The shared bucket already allows
cross-origin reads. To retry or backfill a release, run **Create Pull Request or Release** on
`main` with `cdn_release_tag` set to the existing GitHub tag, such as `v0.2.0`. This only runs the
CDN job. It resumes matching uploads and refuses to replace changed files. The version's
`manifest.json` is written last. Run `pnpm test:cdn` to test locally without credentials.

npm publishing needs no secret: each package names this repository and the workflow `changeset-version.yml`
as its trusted publisher on npmjs.com (Settings → Trusted Publisher, `npm publish` allowed). That is only
possible for packages that exist, and lapses if nothing is published within two days. The repository variable
`NPM_PUBLISH` is no longer read and can be deleted. The changelog links to the pull requests need
`GITHUB_TOKEN`, which the workflow has; a local `pnpm version-packages` leaves them empty.

By hand, for npm alone:

    pnpm build
    node playground/npm-test.mjs && node playground/npm-test.mjs dev   # installed in an empty project with Vite: a program of each type
    pnpm version-packages   # bumps the versions and writes the changelogs; review and commit them
    pnpm release            # publishes what is not on npm yet; asks for the second factor, can be repeated

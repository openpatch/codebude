# Parts by others

| Part | Where | License |
|---|---|---|
| React, React DOM, Scheduler and React Router | Browser app, see `app.license.md` in the build | MIT |
| javac and the class descriptions of `java.base` (OpenJDK) | `compiler.wasm`, `sdk.bin`; patched when building, see `compiler/` | [GPLv2 with Classpath Exception](openjdk.license.md) |
| [TeaVM](https://github.com/konsoletyper/teavm) (its class library and loader) | `compiler.wasm`, `compiler-loader.js` | Apache License 2.0 |
| [teavm-javac](https://github.com/konsoletyper/teavm-javac) | some files in `compiler/`, marked in their headers | Apache License 2.0 |
| [Scratch for Java](https://github.com/openpatch/scratch-for-java) | `jaja-scratch` | MIT, text in `scratch-for-java.license.md` |
| [CodeMirror and Lezer](https://codemirror.net), [micromark](https://github.com/micromark/micromark) | `codebude-ide.js` | MIT, texts in `codebude-ide.licenses.txt` |
| [Pyodide](https://pyodide.org) 314.0.8 with CPython 3.14 | `python/pyodide/` | MPL 2.0; Python: PSF License |
| Python libraries: numpy, pandas, matplotlib, pillow, pygame-ce, sympy, mpmath, jedi, parso and what they need | `python/pyodide/*.whl`, unchanged; each file holds its license | BSD, MIT, PSF, LGPL 2.1 (pygame-ce) and similar |
| [pyflakes](https://github.com/PyCQA/pyflakes) 4.1.0 | `python/pyodide/pyflakes.whl` | MIT |
| The turtle module of CPython, with the canvas of [Hyperbook](https://github.com/openpatch/hyperbook) | `python/modules.json`, `python/turtle-canvas.js` | PSF License, MIT |
| [sql.js](https://github.com/sql-js/sql.js) 1.17.0 with SQLite | `sql/`, `nrw/part.js` | MIT, public domain |
| [typst.ts](https://github.com/Myriad-Dreamin/typst.ts) 0.7.0 with [Typst](https://github.com/typst/typst) | `typst/` | Apache License 2.0 |
| [p5.js](https://p5js.org) 2.3.4 | `p5/p5.min.js`, unchanged; its names in `p5/names.json` | LGPL 2.1, text in `p5.license.txt` |
| [OpenSCAD](https://openscad.org) 2026.10.08 | `openscad/openscad.js`, `openscad.wasm`, its own build, unchanged | GPLv2 or later; source: https://github.com/openscad/openscad |
| [PythonSCAD](https://pythonscad.org) 1.2.2 with CPython 3.14 | `openscad/pythonscad.*`, its own build; packed, without the files of `ensurepip` | GPLv2; Python: PSF License; source: https://github.com/pythonscad/pythonscad/tree/v1.2.2 |
| [BOSL2](https://github.com/BelfrySCAD/BOSL2), [MCAD](https://github.com/openscad/MCAD) | `openscad/libraries/`, without examples and tests; each file holds the license | BSD 2-Clause, LGPL 2.1 |
| [three.js](https://threejs.org) 0.186.1 | `openscad/view.js` | MIT |
| Roboto | `openscad/Roboto-Regular.ttf`, unchanged | Apache License 2.0 |
| The comparison of pictures, from [Hyperbook](https://github.com/openpatch/hyperbook) | `codebude-ide.js` | MIT |
| [Blockly](https://github.com/google/blockly) 13.5.1 | `codebude-edit-blocks.js`, `blockly/` | Apache License 2.0 |
| [MakeCode](https://github.com/microsoft/pxt) 13.3.1 and [MakeCode for the Calliope mini](https://github.com/microsoft/pxt-calliope) 9.1.2: compiler, blocks, simulator, libraries and their German translation | `calliope/`, and what `board.js` tells the chips at the USB cable; without the editor, changed as `scripts/calliope.mjs` says | MIT, texts in `makecode.license.txt` |
| [Blockly](https://github.com/google/blockly) 13.1.1 with two of its plugins | `calliope/blocks.js` | Apache License 2.0, text in `blockly.license.txt` |
| [LZMA-JS](https://github.com/LZMA-JS/LZMA-JS) 2.3.2 | `calliope/worker.js` | MIT, text in `lzma.license.txt` |
| The firmware of the Calliope mini, as MakeCode compiled it | `calliope/firmware/`, unchanged; a part of every `.hex` file | MIT (runtime of the micro:bit and CODAL, Lancaster University) and others; it contains Nordic Semiconductor's SoftDevice, under Nordic's own license: only for chips by Nordic, as in the Calliope mini |
| Libertinus Serif, New Computer Modern, DejaVu Sans Mono | `typst/`, unchanged | SIL Open Font License 1.1, GUST Font License, DejaVu's license |
| Scratch's engine: [scratch-vm, scratch-render, scratch-storage, scratch-svg-renderer](https://github.com/scratchfoundation/scratch-editor) 16.1.0, [scratch-audio](https://github.com/scratchfoundation/scratch-audio) 2.0.277, [scratch-l10n](https://github.com/scratchfoundation/scratch-l10n) 6.2.29; parts of the editor in `packages/blockflow/src/gui` | `blockflow/` | **AGPL 3.0**, texts in `blockflow/licenses.txt` |
| [scratch-blocks](https://github.com/scratchfoundation/scratch-blocks) 2.2.27 with Blockly | `blockflow/` | Apache License 2.0 |

`blockflow/`, the projects with sprites and blocks, is under the AGPL, unlike the rest of Codebude. It is a package of its own that the IDE loads only for such projects. Whoever offers a build with this folder has to offer the source of that build, too: this repository in the same version. Without the folder everything else works.
Scratch is a project of the Scratch Foundation, which does not sponsor, authorize or endorse Codebude.

The robot projects (`ev3/`) hold no code by LEGO. Their instructions follow the sources of the EV3 firmware that LEGO published, and tests compare with them.
LEGO, MINDSTORMS and EV3 are trademarks of the LEGO Group, which does not sponsor, authorize or endorse Codebude.
Microsoft and MakeCode are trademarks of Microsoft, and the Calliope mini is a product of Calliope gGmbH; neither sponsors, authorizes or endorses Codebude.

The file `Patches.java` and others in `compiler/` replace parts of javac or TeaVM. The complete source of `compiler.wasm` is this
repository together with the JDK's `jdk.compiler` module of the revision named in `compiler/gradle.properties`.

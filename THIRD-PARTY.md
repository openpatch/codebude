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
| [sql.js](https://github.com/sql-js/sql.js) 1.17.0 with SQLite | `sql/` | MIT, public domain |
| [typst.ts](https://github.com/Myriad-Dreamin/typst.ts) 0.7.0 with [Typst](https://github.com/typst/typst) | `typst/` | Apache License 2.0 |
| [p5.js](https://p5js.org) 2.3.4 | `p5/p5.min.js`, unchanged; its names in `p5/names.json` | LGPL 2.1, text in `p5.license.txt` |
| [OpenSCAD](https://openscad.org) 2026.10.08 | `openscad/openscad.js`, `openscad.wasm`, its own build, unchanged | GPLv2 or later; source: https://github.com/openscad/openscad |
| [PythonSCAD](https://pythonscad.org) 1.2.2 with CPython 3.14 | `openscad/pythonscad.*`, its own build; packed, without the files of `ensurepip` | GPLv2; Python: PSF License; source: https://github.com/pythonscad/pythonscad/tree/v1.2.2 |
| [BOSL2](https://github.com/BelfrySCAD/BOSL2), [MCAD](https://github.com/openscad/MCAD) | `openscad/libraries/`, without examples and tests; each file holds the license | BSD 2-Clause, LGPL 2.1 |
| [three.js](https://threejs.org) 0.186.1 | `openscad/view.js` | MIT |
| Roboto | `openscad/Roboto-Regular.ttf`, unchanged | Apache License 2.0 |
| The comparison of pictures, from [Hyperbook](https://github.com/openpatch/hyperbook) | `codebude-ide.js` | MIT |
| [Blockly](https://github.com/google/blockly) 13.5.1 | `codebude-edit-blocks.js`, `blockly/` | Apache License 2.0 |
| Libertinus Serif, New Computer Modern, DejaVu Sans Mono | `typst/`, unchanged | SIL Open Font License 1.1, GUST Font License, DejaVu's license |

The robot projects (`ev3/`) hold no code by LEGO. Their instructions follow the sources of the EV3 firmware that LEGO published, and tests compare with them.
LEGO, MINDSTORMS and EV3 are trademarks of the LEGO Group, which does not sponsor, authorize or endorse Codebude.

The file `Patches.java` and others in `compiler/` replace parts of javac or TeaVM. The complete source of `compiler.wasm` is this
repository together with the JDK's `jdk.compiler` module of the revision named in `compiler/gradle.properties`.

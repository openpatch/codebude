# Parts by others

| Part | Where | License |
|---|---|---|
| javac and the class descriptions of `java.base` (OpenJDK) | `compiler.wasm`, `sdk.bin`; patched when building, see `compiler/` | GPLv2 with Classpath Exception |
| [TeaVM](https://github.com/konsoletyper/teavm) (its class library and loader) | `compiler.wasm`, `compiler-loader.js` | Apache License 2.0 |
| [teavm-javac](https://github.com/konsoletyper/teavm-javac) | some files in `compiler/`, marked in their headers | Apache License 2.0 |
| [Scratch for Java](https://github.com/openpatch/scratch-for-java) | `jaja-scratch` | MIT, text in `scratch-for-java.license.md` |
| [CodeMirror and Lezer](https://codemirror.net), [micromark](https://github.com/micromark/micromark) | `jaja-ide.js` | MIT, texts in `jaja-ide.licenses.txt` |
| The cat of [Scratch for Java Studio](https://github.com/openpatch/scratch-for-java-ide) | the app and the website | MIT |

The file `Patches.java` and others in `compiler/` replace parts of javac or TeaVM. The complete source of `compiler.wasm` is this
repository together with the JDK's `jdk.compiler` module of the revision named in `compiler/gradle.properties`.

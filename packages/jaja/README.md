# @code-bude/jaja

Compiles and runs Java in the browser: javac itself, as WebAssembly, and a translation to JavaScript. No server, no user interface.
For an IDE see `@code-bude/ide`.

```js
import { Jaja } from "@code-bude/jaja";
import nrw from "@code-bude/jaja-nrw";

const jaja = new Jaja({ libraries: [nrw] });
const program = await jaja.compile({ "Main.java": "public class Main { … }" });
if (program.ok) {
  await jaja.run(program, {
    onOutput: text => console.log(text),
    onEnd: (state, error) => console.log(state, error?.message),
  });
} else {
  for (const m of program.messages) console.log(`${m.file}:${m.line} ${m.text}`);
}
```

`run` returns a `Session`: `stop()`, `pause()`, `resume("over")`, `setBreakpoints({ "Main.java": [12] })`, `stack`, `variables()`.
A program with a stage hands its canvas to `onScreen`. All options are in `index.d.ts`.

Pass initial Java system properties in the run options, for example
`jaja.run(program, { properties: { "tour.step": "3" } })`. Each session has its own properties.
Java class resources and property bundles use the project and library assets. Class-relative paths
start in the class package, and class loader paths start at the asset root.

The AWT clipboard supports plain text. Scratch supplies the text from its copy and paste handlers.
Other hosts can provide `clipboard: { read, write }` in the run options. The synchronous `read()`
returns the latest pasted text and `write(text)` handles a copy. Without a host, Jaja remembers
copies for the session and requests a browser clipboard write when available. Browser permissions
and user gestures determine whether that write succeeds.

The compiler runs in a worker. It loads its files (`compiler.wasm`, `sdk.zip`, …) from the folder of `index.js`,
through `new URL(…, import.meta.url)`, which common bundlers understand. From another origin, the files need CORS headers.

`session.objects()` lists the living objects that can be reached from fields and local variables of paused calls;
an object that only a lambda holds is not found.

## A library of your own

A library is an object with two or three addresses; `packages/nrw` is the smallest example.

- `manifest.json`: `{ "packages": ["zoo"], "entries": [], "classes": ["zoo.Animal"] }`
- `sources.json`: `{ "zoo/Animal.java": "package zoo; …" }`
- `blocks.json`, optional: blocks for the IDE's palette (`Block` in `index.d.ts`).
- `resources.bin`, optional: pictures and other files one after the other; the manifest has `"resources": { "zoo/cat.png": [0, 1200] }`.

`create(session)`, optional, returns the browser side: bodies of `native` methods, and a loop for programs with a stage
(`packages/scratch/src/host.js`). The debugger does not stop inside a library.

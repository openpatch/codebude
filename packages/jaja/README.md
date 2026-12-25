# @openpatch/jaja

Compiles and runs Java in the browser: javac itself, as WebAssembly, and a translation to JavaScript. No server, no user interface.
For an IDE see `@openpatch/codebude-ide`.

```js
import { Jaja } from "@openpatch/jaja";
import nrw from "@openpatch/jaja-nrw";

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

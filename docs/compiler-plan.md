# Plan: Jaja's compiler

Status: accepted 2026-12-25; step 1 done, step 2 next.

## Decision

Use the real `javac`, running in the browser as WebAssembly, and our own JavaScript generator behind it
(`ToJs`, from the spike). Do not write a parser and type checker.

    learner's .java ─► javac (parse, check) ─► ToJs (JavaScript) ─► runtime (run, pause, step)
                          ▲ signatures            ▲ colouring
                          └──── library packages (compiled ahead of time) ────┘

### Why

Measured in headless Chromium with TeaVM's prebuilt compiler (teavm.org/playground), against Scratch 7.4:

| | first compile | after some repeats |
|---|---|---|
| Hello world | 36 ms | 4 ms |
| demos/shader (5 files, 166 lines) | 61 ms | 14 ms |
| demos/tiled (13 files, 564 lines) | 95 ms | 27 ms |

Plus about 110 ms once to load. Files came from localhost, so download time is not included.
These times are javac writing class files, not JavaScript; ToJs has not run in the browser yet.

| | javac in WebAssembly | own compiler in TypeScript |
|---|---|---|
| Java support | all of it, sealed types and record patterns tested | what we write |
| Correctness | the reference | generics, inference, overloads are years of edge cases |
| Work left | port ToJs (722 lines, exists) | the whole front end; the online-ide's is about 18,000 lines |
| Download | 1.1 MB brotli (4.1 MB), includes TeaVM's own code generator, which we don't need | much smaller |
| Error messages | javac's, German exists; we can reword by error code | ours from the start |
| Completion, hover | to build on javac's tree and types | to build as well |
| Licence | that module is GPLv2 with Classpath Exception | free choice |
| Browser | needs WebAssembly GC | any |

## Design

**Packages.** A library is an npm package with
- its compiled JavaScript,
- its signatures for javac (class files without method bodies),
- its resources, its `native` methods in JavaScript and the names of the packages it needs.

It is compiled ahead of time, on the JVM, by the same ToJs. The browser only compiles the learner's files.

**Pausing.** The spike decides per whole program which methods can pause. Libraries compiled ahead of time
cannot know the learner's code, so the rule becomes: a library method can pause if it can reach a method that
code outside the library may override or implement. Such methods get both forms, plain and pausable.

**JDK.** Small and in Java where possible: our own `ArrayList`, `HashMap`, ... compiled by ToJs like any
library. That also fixes the spike's gap that a lambda inside `list.forEach` cannot be paused. Only leaves such as
`Math` and `String` are written in JavaScript. javac sees only the classes and methods we have, so using
another one is a compile error with a line number, not a crash while running.

**API** (no IDE attached):

    const jaja = await createJaja({ libraries: [scratch, nrw] });
    const program = await jaja.compile({ "Main.java": source });   // program.diagnostics
    const run = program.run("Main", { stdout, stdin, canvas });     // run.pause(), stepInto(), stop() ...

javac runs in a web worker.

## Steps

Each step ends with a check that decides whether the next one starts.

1. **ToJs in the browser.** Build javac and ToJs from source with TeaVM (the prebuilt one only offers class files, and
   behaves like Java 21; the teavm-javac sources now fetch JDK 25).
   *Check:* the demos above give the same JavaScript in the browser as on the JVM; time and size measured.
   **Done 2026-12-25**, see "Result of step 1".
2. **Libraries ahead of time.** Separate compilation, the pausing rule above, signature files.
   *Check:* the 38 scenes, the input tests and `PortableBehaviorChecks` still pass with learner code compiled
   separately; speed and size against the spike.
3. **JDK subset**, with tests that run on the JVM and in Jaja and compare the output.
   *Check:* the language tests pass; unsupported classes are reported while compiling.
4. **Runner.** API, web worker, console input and output, exceptions with Java line numbers, stop, debugger.
   *Check:* breakpoints and step into/over/out also in event methods, constructors and lambdas.
5. **NRW package**: the smallest real library, proves the package format. Written from the published NRW class
   documentation, not copied from the online-ide.
6. **Scratch package**: `Window`'s game loop, sound, storage for saving, gamepads.
   *Check:* the example programs run; so far they were only compiled.
7. **Learner-friendly errors** (German and English, by javac's error code), then completion and hover if wanted.

## Result of step 1

`compiler/` builds javac (JDK 25) and ToJs into one module. `setup.sh` builds, `check.sh` compares.

- **Same output.** In Chromium 151 and Firefox 161 the JavaScript is byte for byte what the JVM makes: for Scratch with
  its extensions and the test programs, for 458 example programs (all but `benchmark/`, which measures the JVM), and for
  8,000 random number literals. The 38 scenes and the input tests pass with the JavaScript made in the browser.
- **Time**, compiling *everything* from source, Scratch included (24,000 lines and the extensions):
  first 1.1 s, then 0.7 s in Chromium; 1.9 s and 1.6 s in Firefox. Hello world: 44 ms, then about 10 ms in Chromium; about 20 ms in Firefox.
  Loading: 0.2 s in Chromium, 0.5 s in Firefox, from localhost.
- **Size**: 2.6 MB, 0.7 MB with brotli. The JDK signatures are another 3 MB, because they still hold all of `java.*`;
  step 3 cuts them down to what Jaja supports.
- TeaVM 0.17 errors found and worked around in `Patches`, `TextBlocks` and `Numbers`: `String.stripIndent` with empty lines, reading
  floats (last digit, hexadecimal), writing doubles (last digit). Its regular expressions are too slow for large texts.
  The runtime does not use TeaVM, so learners' programs are not affected by such errors.

Not checked: Edge itself (same engine as Chromium), Windows, a slow computer, memory use.

## Where it stands (2026-12-25)

- Step 3 is done for typical school programs, step 4 in the test page (`playground/`), not yet as a package with an API.
- Step 5: `libraries/nrw` behaves like the official classes in random tests; no DatabaseConnector.
- Step 6: sound, saving, gamepads and compressed Tiled layers work in the test page; every bundled example was run.
- Step 2 is the next one: Scratch is still compiled with every run (about 1.4 s).
- Decided: standard Java, imports are required. A missing one is an error that names the import.

## Fallback

Not needed, step 1 worked.


If step 1 fails (ToJs does not get through TeaVM, or it is too large or slow), in this order:
1. Use javac's class files as they are and generate JavaScript from bytecode. The prebuilt module already works
   for that; local variable names and lines are in the debug information, but the code is harder to read and step.
2. Write our own front end in TypeScript for a school subset, libraries still compiled by javac ahead of time.

## Open

- **Licence.** The compiler module contains javac (GPLv2 with Classpath Exception), so its sources must be offered.
  Runtime, API and libraries stay separate and can be MIT. ToJs links to javac's internals: check before release.
  The teavm-javac repository has Apache 2.0 file headers but no licence file: ask its author.
- **npm name.** `jaja` is taken (one release, by someone else). `@openpatch/jaja` was not found on npm.

## Decided

- GPL for the compiler module is fine.
- Target browsers: newest Firefox and Edge on Windows 11. Both have WebAssembly GC. Test in both engines.

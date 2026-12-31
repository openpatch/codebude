# @code-bude/ide

An IDE as one HTML element, for Java, Python, websites, SQL, p5.js, Typst, OpenSCAD and robots: files, editor, console, stage, JUnit tests and debugger. Everything runs in the browser.
Documentation with live examples: https://openpatch.github.io/codebude/embed.html

## With a bundler

    npm install @code-bude/ide

```js
import "@code-bude/ide"; // defines <codebude-ide>
```

It is tested with Vite. During development, Vite must leave these packages as they are, otherwise it loses their files:

```js
// vite.config.js
export default {
  optimizeDeps: { exclude: ["@code-bude/ide", "@code-bude/assembler", "@code-bude/jaja", "@code-bude/jaja-scratch", "@code-bude/jaja-nrw", "@code-bude/jaja-junit", "@code-bude/jaja-zeichnen", "@code-bude/jaja-ui", "@code-bude/python", "@code-bude/sql", "@code-bude/typst", "@code-bude/p5", "@code-bude/openscad", "@code-bude/ev3", "@code-bude/calliope", "@code-bude/blockflow"] },
};
```

The build contains the files of all languages, about 100 MB. A page only loads what its project needs.

## Without a bundler

Take `dist-embedded.zip` from the [releases](https://github.com/openpatch/codebude/releases): one folder with everything.
It must come from a web server, not from `file:`.

```html
<script type="module" src="codebude/codebude-ide.js"></script>

<codebude-ide lang="de" storage-key="lesson-3" style="height: 600px">
  <script type="text/x-java" data-file="Main.java">
    public class Main {
      public static void main(String[] args) {
        System.out.println("Hallo");
      }
    }
  </script>
  <script type="text/x-java" data-file="MainTest.java" data-hidden>…</script>
  <link data-file="bee.png" href="pictures/bee.png">
</codebude-ide>
```

With a bundler, leave out the first line.

`libraries` says what a project uses. For Java: `scratch`, `nrw`, `junit`, and the opt-in `zeichnen` and `ui` libraries, or the original three without the attribute. `python`, `web`, `sql`, `typst`, `p5`, `openscad`, `pythonscad`, `ev3`, `calliope` and `assembler`
are the other types of projects; their runners (`packages/python`, `sql`, `typst`, `p5`, `openscad`, `ev3`, `calliope`, `assembler`) are loaded when a project needs them.

`blockflow`, sprites with the blocks of Scratch, needs the package [`@code-bude/blockflow`](../blockflow), which is under the AGPL and therefore not installed with this one. Its README says how to add it.

There are three layouts:

- without `layout`: small, for a task inside a text. Files are tabs, the output is beside them, hidden tests give a report.
- `layout="player"`: only Run and what the program shows, stage or console; something with `slot="poster"` is seen before the first start.
- `layout="page"`: fills a window. File tree, Scratch blocks, class diagram, live objects, panels. `platform/server/src/web/` builds an app with a
  start page, menus and stored projects around it (`dist/app`, https://codebude.openpatch.org/).

On a page that gives tasks, `file-actions="create rename"` says what readers may do with files (`create`, `upload`, `rename`, `delete`; `none` for nothing;
without the attribute everything). `autorun` starts by itself. `packages` adds packages from pypi.org to Python (`packages="perlin-noise"`).

All attributes, methods and events are in `src/index.d.ts`; colours, fonts and measures are CSS variables such as `--codebude-accent`,
other styles go to `::part(…)`.

Keys: Ctrl+Enter runs, Ctrl+Space completes, F9 sets a breakpoint, F2 renames everywhere, Tab indents (press Escape first to leave the editor with it).
On devices with a touch screen, keys that a game asks for with `KeyCode` appear as buttons below the stage.

| File in `src/` | |
|---|---|
| `index.js` | the element; `markup.js` and `style.js` are its layouts, `text.js` German and English |
| `types.js` | what differs between the types of projects: files, start, tests, runner, an editor and buttons of its own |
| `web.js`, `web-boot.js`, `p5.js`, `python.js`, `typst-language.js`, `openscad-language.js`, `assembler-language.js` | websites and their frame, sketches; reading Python; colours for Typst, OpenSCAD and assembler |
| `comparison.js`, `compare.js` | a drawing beside its template; how close two pictures are |
| `editor.js`, `paths.js`, `comments.js` | CodeMirror, completion of file paths, comments on lines |
| `diagram.js` | class and object diagram |
| `files.js`, `tree.js`, `preview.js`, `tiled.js` | kinds of files, ZIP, stored changes, file tree, previews |
| `editors.js`, `edit-picture.js`, `edit-svg.js`, `svg-path.js`, `asset-library.js` (the collection of costumes and sounds), `edit-animation.js`, `edit-frames.js`, `edit-sound.js`, `edit-map.js`, `edit-palette.js`, `edit-shader.js` | the editors of the full page, loaded when they are needed (`edit-parts.js`: what they share; `pixels.js`, `layers.js`, `palettes.js`, `pixel-font.js`, `sound.js`, `tmx.js`: the work without a page) |
| `edit-blocks.js` | blocks and connections of a robot, with Blockly; loaded when needed |
| `designer.js`, `stage-code.js` | the stage designer and the chooser for bundled pictures and sounds, loaded when needed; how the designer reads and changes Java |
| `palette.js` | Scratch's blocks, from the library's `blocks` |
| `ask-line.js` | input in the console; `player.js`, `game-page.js`: exported programs |
| `report.js` | results of tests |
| `touch.js` | keys on the screen |

# @openpatch/jaja-ide

A Java IDE as one HTML element: files, editor, console, stage, JUnit tests and debugger. Everything runs in the browser.
Documentation with live examples: https://openpatch.github.io/jaja/embed.html

```html
<script type="module" src="standalone/jaja-ide.js"></script>

<jaja-ide lang="de" storage-key="lesson-3" style="height: 600px">
  <script type="text/x-java" data-file="Main.java">
    public class Main {
      public static void main(String[] args) {
        System.out.println("Hallo");
      }
    }
  </script>
  <script type="text/x-java" data-file="MainTest.java" data-hidden>…</script>
  <link data-file="bee.png" href="pictures/bee.png">
</jaja-ide>
```

For a plain web page, copy the folder `dist/standalone` (it holds everything). It must come from a web server, not from `file:`.
With a bundler: `import "@openpatch/jaja-ide";`

There are two layouts:

- without `layout`: small, for a task inside a text. Files are tabs, the output is beside them, hidden tests give a report.
- `layout="page"`: fills a window. File tree, Scratch blocks, class diagram, live objects, panels. `app/` builds an app with a
  start page, menus and stored projects around it (`dist/app`, https://openpatch.github.io/jaja/app/).

All attributes, methods and events are in `src/index.d.ts`; colours, fonts and measures are CSS variables such as `--jaja-accent`,
other styles go to `::part(…)`.

Keys: Ctrl+Enter runs, Ctrl+Space completes, F9 sets a breakpoint, F2 renames everywhere, Tab indents (press Escape first to leave the editor with it).
On devices with a touch screen, keys that a game asks for with `KeyCode` appear as buttons below the stage.

| File in `src/` | |
|---|---|
| `index.js` | the element; `markup.js` and `style.js` are its two layouts, `text.js` German and English |
| `editor.js`, `paths.js` | CodeMirror, completion of file paths |
| `diagram.js` | class and object diagram |
| `files.js`, `tree.js`, `preview.js`, `tiled.js` | kinds of files, ZIP, stored changes, file tree, previews |
| `editors.js`, `edit-picture.js`, `edit-sound.js`, `edit-map.js` | the editors of the full page, loaded when they are needed (`edit-parts.js`: what they share; `pixels.js`, `sound.js`, `tmx.js`: the work without a page) |
| `designer.js`, `stage-code.js` | the stage designer and the chooser for bundled pictures and sounds, loaded when needed; how the designer reads and changes Java |
| `palette.js` | Scratch's blocks, from the library's `blocks` |
| `report.js` | results of tests |
| `touch.js` | keys on the screen |

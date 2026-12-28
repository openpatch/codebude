# @code-bude/blockflow

Projects with sprites and blocks for the IDE [`@code-bude/ide`](https://www.npmjs.com/package/@code-bude/ide): the blocks, the engine and the stage of Scratch 3 without its editor and without its servers. A project is a list of files:

```
Stage/code.scratch  the stage: blocks, variables for all sprites, which of them are shown
Stage/meadow.png    a backdrop
Cat/code.scratch    a sprite: blocks, position, size, its variables, the order of its costumes
Cat/cat-a.png       a costume
Cat/meow.wav        a sound
```

`.sb3` files can be opened and saved. Extensions that need the internet, a camera or a device are left out; there are the pen and music.

## License

**AGPL-3.0-only**, unlike the other packages of Codebude, because Scratch's engine is. The IDE does not install this package. Who adds it to a website has to offer the source of the whole to its users, under the same license; this is no legal advice.

```js
import { CodebudeIde } from "@code-bude/ide";
CodebudeIde.blockflow = () => import("@code-bude/blockflow");
```

Blockly looks for its pictures in a folder, and bundlers do not follow that. Copy `dist/media` to your website and say where it is, with a slash at the end:

```js
import { places } from "@code-bude/blockflow/editor";
places.media = "/blocks-media/";
```

The source: [packages/blockflow](https://github.com/openpatch/codebude/tree/main/packages/blockflow), and for the engine [scratch-editor](https://github.com/scratchfoundation/scratch-editor), [scratch-blocks](https://github.com/scratchfoundation/scratch-blocks) and [scratch-audio](https://github.com/scratchfoundation/scratch-audio) in the versions that `package.json` names. The files in `src/gui` come from the editor of Scratch by way of [Blockflow](https://github.com/openpatch/blockflow). `dist/licenses.txt` has the licenses of everything inside.

Scratch is a project of the Scratch Foundation, which has nothing to do with this package.

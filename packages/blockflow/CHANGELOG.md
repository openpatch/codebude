# @code-bude/blockflow

## 0.4.1

### Patch Changes

- [`e405240`](https://github.com/openpatch/codebude/commit/e40524002df44b2d970194475d02e7662c0360dc) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Dark mode in the compact layout: the mini PC of assembler can be read again, and the stages of EV3, Blockflow and Calliope mini are no longer on a light background.

## 0.4.0

### Minor Changes

- [`d6bd1dc`](https://github.com/openpatch/codebude/commit/d6bd1dcc2c5f7d3282310e7cc4c2796abc863be6) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - A new type of project: sprites and blocks, with Scratch's engine. Each sprite is a folder with its blocks (`code.scratch`), costumes and sounds, which open in the picture and sound editors, and `.sb3` files can be opened and saved. The engine is under the AGPL, so it is the separate package `@code-bude/blockflow`, which the IDE does not install.

- [`1c4de2f`](https://github.com/openpatch/codebude/commit/1c4de2fae3350d356eb9179f3c3f9466dc1e6cb0) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - On phones, the IDE shows one part at a time: the code, what the program shows, or a panel, chosen with buttons at the bottom. "Run" goes to the part where something happens; a dot at the console says that there is new text. While a program is run step by step, the code and the debugger share the screen. On its side, a phone shows the code beside the stage. Beside other content, narrow IDEs change between code and output, so that an empty output takes no place. Buttons are larger for fingers, and the blocks for sprites come when somebody taps on their kind. On larger screens too, a button below the categories folds the blocks for sprites away, for more room; the browser remembers it.

- [`ae7a3b3`](https://github.com/openpatch/codebude/commit/ae7a3b34e76bcc291f4b47cf96bab89c25b0a291) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Projects with sprites and blocks have their sprites below the stage, as in Scratch: a click chooses one, and its place, size, direction, costumes and sounds are there, too; a menu renames, copies and removes them. The blocks have the whole height. The file tree is closed at the beginning, and `ui.files: "closed"` does the same for other types. New command: `files`.

- [`cbb5938`](https://github.com/openpatch/codebude/commit/cbb5938a062893425a40ff2561fddc3fdb4b7f03) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Collections of pictures, sounds, sprites and other files: teachers make them on the new page **Assets**, and choose in each task which ones it offers. Admins make a collection one for everybody. Many files are imported at once, from folders, ZIP archives and Scratch projects: what they are is suggested, and can be changed before. The collections are a git repository, too: `git/assets.git`. Students see them only when they choose, and only what they take is copied into their project. A collection is a general one, with any files and folders, also scripts and styles, or one for blocks, with costumes, backdrops, sounds and sprites; only projects with sprites tell costumes and backdrops from other pictures. A sprite of a collection can bring its blocks along (`code.scratch`). The server's own collection now comes before the small one of the app instead of replacing it; `--assets-only` leaves the small one out.
  
  A number for the place or size of a sprite is no longer written over while it is being typed.
  
  Tasks with blocks from the git library have their `code.scratch` as text again, not as a file of bytes.

### Patch Changes

- [`a9c79a2`](https://github.com/openpatch/codebude/commit/a9c79a204a958154f0f9d03caf4ccb6d33993e9a) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - With `layout="player"`, only the stage of a project with sprites is shown, without what is below it for changing the sprites. A sprite without a costume has no broken picture.

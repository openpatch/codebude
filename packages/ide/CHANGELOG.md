# @code-bude/ide

## 0.5.0

### Minor Changes

- [`f52b4bf`](https://github.com/openpatch/codebude/commit/f52b4bffc3d2f891caae56d5e9567ed4eb971b02) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Java programs can build windows with buttons, labels, text fields, text areas and lists using the new `ui` library. Windows follow the IDE theme and rows wrap on small screens.
  
  The NRW classes `Client`, `Server` and `Connection` simulate a network in the browser, including in embedded projects. Teachers can enable networking for an assignment so students in the same class can connect across devices.
  
  `DatabaseConnector` and `QueryResult` let Java programs query SQLite databases in the browser and in offline exports. The Messenger and SQLite examples show how to get started.

### Patch Changes

- Updated dependencies [[`154c8e7`](https://github.com/openpatch/codebude/commit/154c8e7b384dc51c6819c64e86523fe7da8a613f), [`f52b4bf`](https://github.com/openpatch/codebude/commit/f52b4bffc3d2f891caae56d5e9567ed4eb971b02)]:
  - @code-bude/jaja-ui@0.2.0
  - @code-bude/jaja-nrw@0.3.0
  - @code-bude/jaja@0.3.0

## 0.4.2

### Patch Changes

- [`e405240`](https://github.com/openpatch/codebude/commit/e40524002df44b2d970194475d02e7662c0360dc) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Dark mode in the compact layout: the mini PC of assembler can be read again, and the stages of EV3, Blockflow and Calliope mini are no longer on a light background.

- [`f511218`](https://github.com/openpatch/codebude/commit/f511218813f0fcb80fcdf2b35fb8b2e2d070f083) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - The gallery loads faster, above all when it is visited again: its pictures are loaded one by one and kept by the browser, instead of being sent with each list.
  On a server, browsers keep the files of the app that never change, and load what each page needs at once instead of one after the other.

- [`72ce928`](https://github.com/openpatch/codebude/commit/72ce92809132cb41ec29d14b4d95f66d5843a795) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Showing a project in the gallery is faster: pictures and sounds that are on the server already are not sent again, and the dialog opens at once and says when it is sending.
  A program that has not run yet runs for a moment, so that its stage or its output becomes the picture, also in Java and Python.
  Everybody who sees a project in the gallery can look at its code.
  The picture of a console breaks long lines and shows short ones larger.
  Teachers can give a project that is in the gallery already another picture, on its page.
- Updated dependencies [[`e405240`](https://github.com/openpatch/codebude/commit/e40524002df44b2d970194475d02e7662c0360dc)]:
  - @code-bude/assembler@0.3.1
  - @code-bude/ev3@0.2.2
  - @code-bude/blockflow@0.4.1
  - @code-bude/calliope@0.3.1

## 0.4.1

### Patch Changes

- [`1494f77`](https://github.com/openpatch/codebude/commit/1494f77e95799e595273f5990e0ff46b8a61f188) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - In the editors for pictures and drawings, a shape that is pressed and dragged at once follows the pointer. It jumped a little when the line below the drawing got shorter.
- Updated dependencies [[`e7a9c2e`](https://github.com/openpatch/codebude/commit/e7a9c2e487aec1a6ded24335d0e3974d3849cd5f)]:
  - @code-bude/jaja@0.2.2

## 0.4.0

### Minor Changes

- [`48aac46`](https://github.com/openpatch/codebude/commit/48aac46b26a74118ccdb9f4833be06540fb3c629) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - A new type of project: assembler for a mini PC with one accumulator, 4096 cells and a screen of 32 × 32 pixels. The registers and the memory can be watched, at any speed, command by command or in the phases fetch, decode and execute. With breakpoints, explained mistakes, completion, keys, input and output, and six examples from one pixel to Snake. A program can be exported as a `.gb` file, which runs in emulators of the Game Boy.

- [`de8befb`](https://github.com/openpatch/codebude/commit/de8befb8926ce3fca831a0d25e040d3d2bb5c7d0) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - The asset library is there for projects of all types, not only for blocks: a button above the files opens pictures, sounds and other files, and what is chosen is copied into the project. `asset-library` can name several libraries, and folders; `asset-library.mjs` writes the list for a folder. A server's library has a new folder `files`, and IDEs on other websites can use it.

- [`c243af8`](https://github.com/openpatch/codebude/commit/c243af85eaff9090ee2884605d8374a91d49d1fc) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - In projects without sprites, the asset library is a place with folders to go through, also with the keys. It shows a picture large, plays a sound with a player and shows the beginning of a text before something is added. It stays open for more, and says what a website needs to show a file. On the page **Assets**, teachers go through the same folders, see pictures large, and give whole folders another name or place.

- [`d6bd1dc`](https://github.com/openpatch/codebude/commit/d6bd1dcc2c5f7d3282310e7cc4c2796abc863be6) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - A new type of project: sprites and blocks, with Scratch's engine. Each sprite is a folder with its blocks (`code.scratch`), costumes and sounds, which open in the picture and sound editors, and `.sb3` files can be opened and saved. The engine is under the AGPL, so it is the separate package `@code-bude/blockflow`, which the IDE does not install.

- [`6edaf14`](https://github.com/openpatch/codebude/commit/6edaf149252f108ec64833c0f2eafe5c5cc4de17) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - A new type of project: the Calliope mini, with the blocks, the compiler and the simulator of Microsoft MakeCode. Programs are sent to the board over USB in Chrome and Edge, or saved as a `.hex` file, and `.hex` files from here or from MakeCode can be opened on the start page.

- [`d6bd1dc`](https://github.com/openpatch/codebude/commit/d6bd1dcc2c5f7d3282310e7cc4c2796abc863be6) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - A collection of costumes, backdrops, sounds and whole sprites to choose from in projects with blocks. Whoever runs the server fills it by putting files into the folder `assets`; on other websites, the attribute `asset-library` names a JSON file in the format of Blockflow.

- [`56c33bc`](https://github.com/openpatch/codebude/commit/56c33bcba16ef1dfbcc334119ecc7fc38e75bcad) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - The editors for the EV3 and the Calliope have the button of the blocks for sprites, too: the blocks to choose from can stay beside the program, or come only when somebody chooses a category. The browser remembers one choice for all of them.

- [`0809c4f`](https://github.com/openpatch/codebude/commit/0809c4f7e5015ab34bafb4dec4325f6836665f8c) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - **From an address …** on the page **Assets** copies collections from another server: from a `library.json`, a folder with one, or a repository on GitHub. **Update** gets later what is new there and leaves alone what a teacher has changed. The server only loads from the internet; `--local-addresses` also allows its own network. `library.json` now says which collections are in a folder, and what they are for.
  
  If many files in an asset library have the same name, such as `Knight/walk.png` and `Boy/walk.png`, the folder gets into the name of the copy: `Knight-walk.png`. The search finds folders further down, too.
  
  A repository on GitHub is enough, without a website: the server gets the files with git, in one go, and `asset-library` takes the address of a repository or of a folder in it as well. A `library.json` can name one list for each language.

- [`1c4de2f`](https://github.com/openpatch/codebude/commit/1c4de2fae3350d356eb9179f3c3f9466dc1e6cb0) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - On phones, the IDE shows one part at a time: the code, what the program shows, or a panel, chosen with buttons at the bottom. "Run" goes to the part where something happens; a dot at the console says that there is new text. While a program is run step by step, the code and the debugger share the screen. On its side, a phone shows the code beside the stage. Beside other content, narrow IDEs change between code and output, so that an empty output takes no place. Buttons are larger for fingers, and the blocks for sprites come when somebody taps on their kind. On larger screens too, a button below the categories folds the blocks for sprites away, for more room; the browser remembers it.

- [`ae7a3b3`](https://github.com/openpatch/codebude/commit/ae7a3b34e76bcc291f4b47cf96bab89c25b0a291) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Projects with sprites and blocks have their sprites below the stage, as in Scratch: a click chooses one, and its place, size, direction, costumes and sounds are there, too; a menu renames, copies and removes them. The blocks have the whole height. The file tree is closed at the beginning, and `ui.files: "closed"` does the same for other types. New command: `files`.

- [`d6bd1dc`](https://github.com/openpatch/codebude/commit/d6bd1dcc2c5f7d3282310e7cc4c2796abc863be6) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - An editor for drawings (SVG): shapes, a pencil, text, colours, groups, order, and the points of a path. It opens on the full page in every type of project. The files stay what they were, apart from scripts and links to other servers, which are taken out with the first change.

- [`e2c2605`](https://github.com/openpatch/codebude/commit/e2c2605dde5b60e3c328dab4033449e3e69690d6) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - A whole folder of the asset library can be added to a project at once. Its files keep their names and folders.

- [`cbb5938`](https://github.com/openpatch/codebude/commit/cbb5938a062893425a40ff2561fddc3fdb4b7f03) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Collections of pictures, sounds, sprites and other files: teachers make them on the new page **Assets**, and choose in each task which ones it offers. Admins make a collection one for everybody. Many files are imported at once, from folders, ZIP archives and Scratch projects: what they are is suggested, and can be changed before. The collections are a git repository, too: `git/assets.git`. Students see them only when they choose, and only what they take is copied into their project. A collection is a general one, with any files and folders, also scripts and styles, or one for blocks, with costumes, backdrops, sounds and sprites; only projects with sprites tell costumes and backdrops from other pictures. A sprite of a collection can bring its blocks along (`code.scratch`). The server's own collection now comes before the small one of the app instead of replacing it; `--assets-only` leaves the small one out.
  
  A number for the place or size of a sprite is no longer written over while it is being typed.
  
  Tasks with blocks from the git library have their `code.scratch` as text again, not as a file of bytes.

- [`97c736a`](https://github.com/openpatch/codebude/commit/97c736a2be762d9bd5f7488c2aac81b56a384a9c) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Tutorials for all types of projects: a file `tutorial.md` appears as a card that shows one step at a time. Every heading with `##` begins a step, and at the last one the card can be hidden and started again later. Steps hold text, code, pictures and sounds or videos of the project; `tutorial.de.md` and `tutorial.en.md` are for one language. **Edit → Tutorial** and a button beside a task write the beginning. New for pages: the event `codebude-step`, the property `step`, and `step` in `open()`.
  
  In a task, students see the card but not the file.

- [`4f90336`](https://github.com/openpatch/codebude/commit/4f90336f5fff7a76657682d4342b0eb7c2bcea46) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Each type of project says which panels it has on a full page, and can bring its own. The memory of the mini PC is now a panel below, which stays open while a program is run step by step. Projects with blocks no longer have a list of problems: mistakes are written to the console. Robots and the Calliope show the file tree only from the second file on. New attributes: `panels="console"` leaves out panels, `file-tree="none"` the file tree.

### Patch Changes

- [`9636325`](https://github.com/openpatch/codebude/commit/96363254db7f3f7484e69fe7b40c5c7d038e1cc0) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - In narrow cards, the words on Run and Run tests are not cut off, whatever font the device has.

- [`a0f8f88`](https://github.com/openpatch/codebude/commit/a0f8f8872d9318139af8c0dd532b419c0a6fc825) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - The closed project search no longer shows below the IDE. Beside other content, the buttons fit narrow cards: they share the width by their labels, and Pause and Stop become icons when there are tests and little space. Long lines wrap on narrow screens there too.

- [`419a1e7`](https://github.com/openpatch/codebude/commit/419a1e75b2877f94375bdd2f9601c351b690ee9d) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Projects with sprites show their stage beside other content and in the layout "player", where it had no height. On phones, an empty console no longer opens over websites, SQL, Typst and models when they start. The arrow keys on the screen no longer cover the registers of the mini PC.

- [`94a3590`](https://github.com/openpatch/codebude/commit/94a35902236f2d0ec6d080f37acf3c67f7ac9966) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - The search offers to replace only while the project can be changed, also if that changes after it was opened first.
- Updated dependencies [[`48aac46`](https://github.com/openpatch/codebude/commit/48aac46b26a74118ccdb9f4833be06540fb3c629), [`d6bd1dc`](https://github.com/openpatch/codebude/commit/d6bd1dcc2c5f7d3282310e7cc4c2796abc863be6), [`6edaf14`](https://github.com/openpatch/codebude/commit/6edaf149252f108ec64833c0f2eafe5c5cc4de17), [`419a1e7`](https://github.com/openpatch/codebude/commit/419a1e75b2877f94375bdd2f9601c351b690ee9d), [`1c4de2f`](https://github.com/openpatch/codebude/commit/1c4de2fae3350d356eb9179f3c3f9466dc1e6cb0), [`ae7a3b3`](https://github.com/openpatch/codebude/commit/ae7a3b34e76bcc291f4b47cf96bab89c25b0a291), [`a9c79a2`](https://github.com/openpatch/codebude/commit/a9c79a204a958154f0f9d03caf4ccb6d33993e9a), [`cbb5938`](https://github.com/openpatch/codebude/commit/cbb5938a062893425a40ff2561fddc3fdb4b7f03), [`4f90336`](https://github.com/openpatch/codebude/commit/4f90336f5fff7a76657682d4342b0eb7c2bcea46)]:
  - @code-bude/assembler@0.3.0
  - @code-bude/blockflow@0.4.0
  - @code-bude/calliope@0.3.0

## 0.3.1

### Patch Changes

- [`ed9e7ba`](https://github.com/openpatch/codebude/commit/ed9e7baf67a4ad27dba1737de545f78496f56d54) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - On phones, the full-page IDE opens with more space for code. Long lines wrap, the file tree starts closed unless saved open, and you can drag the divider to resize the bottom panel or tap the active tab to fold it. Stage projects keep the console closed until they print output.
  
  On narrow screens, the EV3 simulator places its keypad beside the robot world to leave room for the blocks.

## 0.3.0

### Minor Changes

- [`b9e649c`](https://github.com/openpatch/codebude/commit/b9e649cfd27456c8046907049e930842805c8bda) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - The editor has quick open (Ctrl+P) to find files fuzzily, go to line (Ctrl+G), and a cross-file search (Ctrl+Shift+F) with case, whole-word and regex toggles and replace-all. The context menu gains undo and redo. Vim key bindings are opt-in with the `vim` attribute; `:w` saves.

- [`b9e649c`](https://github.com/openpatch/codebude/commit/b9e649cfd27456c8046907049e930842805c8bda) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - In the full-page IDE, the class diagram and the live objects are panels below the editor instead of views beside it, so the stage and the reference stay visible while they are open. The view menu offers them as panels.

### Patch Changes

- [`29a928a`](https://github.com/openpatch/codebude/commit/29a928a101e543f8cfac8398fc152525b5c513c4) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Codebude’s original code is now available under the MIT license. Third-party components retain their own licenses.

- [`2051130`](https://github.com/openpatch/codebude/commit/20511307e3d553b930dac25aeceea916da71ec55) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Running tests opens the console so the test report is visible even when a diagram was open.
- Updated dependencies [[`29a928a`](https://github.com/openpatch/codebude/commit/29a928a101e543f8cfac8398fc152525b5c513c4), [`e39ff21`](https://github.com/openpatch/codebude/commit/e39ff214e854363bdce8daee2f2c59a1af63c538), [`7c12256`](https://github.com/openpatch/codebude/commit/7c12256bfa267d6580759cddcbf7350cdbfea3ff)]:
  - @code-bude/ev3@0.2.1
  - @code-bude/jaja@0.2.1
  - @code-bude/jaja-junit@0.2.1
  - @code-bude/jaja-nrw@0.2.1
  - @code-bude/openscad@0.2.1
  - @code-bude/p5@0.2.1
  - @code-bude/python@0.2.1
  - @code-bude/jaja-scratch@0.2.1
  - @code-bude/sql@0.2.1
  - @code-bude/typst@0.2.1
  - @code-bude/jaja-zeichnen@0.2.1

## 0.2.0

### Minor Changes

- [`b17beca`](https://github.com/openpatch/codebude/commit/b17beca174a2fffbac54f9649fbe882d36ec16cf) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - The embedded IDE closes tabs instead of deleting files, keeps new, upload, rename and remove in the file tree, scrolls the tabs with the mouse wheel and opens files marked `data-open` as tabs at once; the main file always starts open. The show-tree icon has horizontal padding, and the file tree is always available, even without folders.

### Patch Changes

- Updated dependencies [[`b17beca`](https://github.com/openpatch/codebude/commit/b17beca174a2fffbac54f9649fbe882d36ec16cf)]:
  - @code-bude/ev3@0.2.0
  - @code-bude/jaja@0.2.0
  - @code-bude/jaja-junit@0.2.0
  - @code-bude/jaja-nrw@0.2.0
  - @code-bude/jaja-scratch@0.2.0
  - @code-bude/jaja-zeichnen@0.2.0
  - @code-bude/openscad@0.2.0
  - @code-bude/p5@0.2.0
  - @code-bude/python@0.2.0
  - @code-bude/sql@0.2.0
  - @code-bude/typst@0.2.0

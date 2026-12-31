# @code-bude/server

## 0.5.0

### Minor Changes

- [`f52b4bf`](https://github.com/openpatch/codebude/commit/f52b4bffc3d2f891caae56d5e9567ed4eb971b02) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Java programs can build windows with buttons, labels, text fields, text areas and lists using the new `ui` library. Windows follow the IDE theme and rows wrap on small screens.
  
  The NRW classes `Client`, `Server` and `Connection` simulate a network in the browser, including in embedded projects. Teachers can enable networking for an assignment so students in the same class can connect across devices.
  
  `DatabaseConnector` and `QueryResult` let Java programs query SQLite databases in the browser and in offline exports. The Messenger and SQLite examples show how to get started.

## 0.4.2

### Patch Changes

- [`f511218`](https://github.com/openpatch/codebude/commit/f511218813f0fcb80fcdf2b35fb8b2e2d070f083) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - The gallery loads faster, above all when it is visited again: its pictures are loaded one by one and kept by the browser, instead of being sent with each list.
  On a server, browsers keep the files of the app that never change, and load what each page needs at once instead of one after the other.

- [`72ce928`](https://github.com/openpatch/codebude/commit/72ce92809132cb41ec29d14b4d95f66d5843a795) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Showing a project in the gallery is faster: pictures and sounds that are on the server already are not sent again, and the dialog opens at once and says when it is sending.
  A program that has not run yet runs for a moment, so that its stage or its output becomes the picture, also in Java and Python.
  Everybody who sees a project in the gallery can look at its code.
  The picture of a console breaks long lines and shows short ones larger.
  Teachers can give a project that is in the gallery already another picture, on its page.

## 0.4.1

No changes in this release.

## 0.4.0

### Minor Changes

- [`48aac46`](https://github.com/openpatch/codebude/commit/48aac46b26a74118ccdb9f4833be06540fb3c629) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - A new type of project: assembler for a mini PC with one accumulator, 4096 cells and a screen of 32 × 32 pixels. The registers and the memory can be watched, at any speed, command by command or in the phases fetch, decode and execute. With breakpoints, explained mistakes, completion, keys, input and output, and six examples from one pixel to Snake. A program can be exported as a `.gb` file, which runs in emulators of the Game Boy.

- [`de8befb`](https://github.com/openpatch/codebude/commit/de8befb8926ce3fca831a0d25e040d3d2bb5c7d0) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - The asset library is there for projects of all types, not only for blocks: a button above the files opens pictures, sounds and other files, and what is chosen is copied into the project. `asset-library` can name several libraries, and folders; `asset-library.mjs` writes the list for a folder. A server's library has a new folder `files`, and IDEs on other websites can use it.

- [`c243af8`](https://github.com/openpatch/codebude/commit/c243af85eaff9090ee2884605d8374a91d49d1fc) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - In projects without sprites, the asset library is a place with folders to go through, also with the keys. It shows a picture large, plays a sound with a player and shows the beginning of a text before something is added. It stays open for more, and says what a website needs to show a file. On the page **Assets**, teachers go through the same folders, see pictures large, and give whole folders another name or place.

- [`d6bd1dc`](https://github.com/openpatch/codebude/commit/d6bd1dcc2c5f7d3282310e7cc4c2796abc863be6) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - A new type of project: sprites and blocks, with Scratch's engine. Each sprite is a folder with its blocks (`code.scratch`), costumes and sounds, which open in the picture and sound editors, and `.sb3` files can be opened and saved. The engine is under the AGPL, so it is the separate package `@code-bude/blockflow`, which the IDE does not install.

- [`6edaf14`](https://github.com/openpatch/codebude/commit/6edaf149252f108ec64833c0f2eafe5c5cc4de17) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - A new type of project: the Calliope mini, with the blocks, the compiler and the simulator of Microsoft MakeCode. Programs are sent to the board over USB in Chrome and Edge, or saved as a `.hex` file, and `.hex` files from here or from MakeCode can be opened on the start page.

- [`d6bd1dc`](https://github.com/openpatch/codebude/commit/d6bd1dcc2c5f7d3282310e7cc4c2796abc863be6) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - A collection of costumes, backdrops, sounds and whole sprites to choose from in projects with blocks. Whoever runs the server fills it by putting files into the folder `assets`; on other websites, the attribute `asset-library` names a JSON file in the format of Blockflow.

- [`0809c4f`](https://github.com/openpatch/codebude/commit/0809c4f7e5015ab34bafb4dec4325f6836665f8c) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - **From an address …** on the page **Assets** copies collections from another server: from a `library.json`, a folder with one, or a repository on GitHub. **Update** gets later what is new there and leaves alone what a teacher has changed. The server only loads from the internet; `--local-addresses` also allows its own network. `library.json` now says which collections are in a folder, and what they are for.
  
  If many files in an asset library have the same name, such as `Knight/walk.png` and `Boy/walk.png`, the folder gets into the name of the copy: `Knight-walk.png`. The search finds folders further down, too.
  
  A repository on GitHub is enough, without a website: the server gets the files with git, in one go, and `asset-library` takes the address of a repository or of a folder in it as well. A `library.json` can name one list for each language.

- [`1c4de2f`](https://github.com/openpatch/codebude/commit/1c4de2fae3350d356eb9179f3c3f9466dc1e6cb0) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - On phones, the IDE shows one part at a time: the code, what the program shows, or a panel, chosen with buttons at the bottom. "Run" goes to the part where something happens; a dot at the console says that there is new text. While a program is run step by step, the code and the debugger share the screen. On its side, a phone shows the code beside the stage. Beside other content, narrow IDEs change between code and output, so that an empty output takes no place. Buttons are larger for fingers, and the blocks for sprites come when somebody taps on their kind. On larger screens too, a button below the categories folds the blocks for sprites away, for more room; the browser remembers it.

- [`d6bd1dc`](https://github.com/openpatch/codebude/commit/d6bd1dcc2c5f7d3282310e7cc4c2796abc863be6) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - An editor for drawings (SVG): shapes, a pencil, text, colours, groups, order, and the points of a path. It opens on the full page in every type of project. The files stay what they were, apart from scripts and links to other servers, which are taken out with the first change.

- [`cbb5938`](https://github.com/openpatch/codebude/commit/cbb5938a062893425a40ff2561fddc3fdb4b7f03) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Collections of pictures, sounds, sprites and other files: teachers make them on the new page **Assets**, and choose in each task which ones it offers. Admins make a collection one for everybody. Many files are imported at once, from folders, ZIP archives and Scratch projects: what they are is suggested, and can be changed before. The collections are a git repository, too: `git/assets.git`. Students see them only when they choose, and only what they take is copied into their project. A collection is a general one, with any files and folders, also scripts and styles, or one for blocks, with costumes, backdrops, sounds and sprites; only projects with sprites tell costumes and backdrops from other pictures. A sprite of a collection can bring its blocks along (`code.scratch`). The server's own collection now comes before the small one of the app instead of replacing it; `--assets-only` leaves the small one out.
  
  A number for the place or size of a sprite is no longer written over while it is being typed.
  
  Tasks with blocks from the git library have their `code.scratch` as text again, not as a file of bytes.

- [`97c736a`](https://github.com/openpatch/codebude/commit/97c736a2be762d9bd5f7488c2aac81b56a384a9c) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Tutorials for all types of projects: a file `tutorial.md` appears as a card that shows one step at a time. Every heading with `##` begins a step, and at the last one the card can be hidden and started again later. Steps hold text, code, pictures and sounds or videos of the project; `tutorial.de.md` and `tutorial.en.md` are for one language. **Edit → Tutorial** and a button beside a task write the beginning. New for pages: the event `codebude-step`, the property `step`, and `step` in `open()`.
  
  In a task, students see the card but not the file.

- [`4f90336`](https://github.com/openpatch/codebude/commit/4f90336f5fff7a76657682d4342b0eb7c2bcea46) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Each type of project says which panels it has on a full page, and can bring its own. The memory of the mini PC is now a panel below, which stays open while a program is run step by step. Projects with blocks no longer have a list of problems: mistakes are written to the console. Robots and the Calliope show the file tree only from the second file on. New attributes: `panels="console"` leaves out panels, `file-tree="none"` the file tree.

### Patch Changes

- [`54316ef`](https://github.com/openpatch/codebude/commit/54316efbd976b90d32d3ad11a48fee71efc3cf48) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Whoever imports folders of assets that have a `collection.json`, such as collections from another server, gets collections of the type that it names. Neither this file nor `library.json` is taken for an asset.

- [`b5c996c`](https://github.com/openpatch/codebude/commit/b5c996c0d0d030dc993e2582003e4b961508e7fe) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - The limit for wrong passwords and codes also holds for many attempts at the same time.
  
  The gallery reads only the projects of the page that is shown, also when searching.
  
  The daily backup is made at night (`--hour`, 3 by default) instead of whenever the server was started, does not keep anybody waiting, and can be copied to a second folder (`--copies`).

- [`90a1875`](https://github.com/openpatch/codebude/commit/90a1875f8cd7aaced34d3fa286cade0f6ca4c158) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - The server keeps each picture, sound and file written by a program once, instead of again with every saved change. Projects from before stay as they are until they are saved again.
  
  Before an update changes the database tables, the server makes a copy, and the deployment puts it back if the new version does not start.

- [`ae7a3b3`](https://github.com/openpatch/codebude/commit/ae7a3b34e76bcc291f4b47cf96bab89c25b0a291) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Projects with sprites and blocks have their sprites below the stage, as in Scratch: a click chooses one, and its place, size, direction, costumes and sounds are there, too; a menu renames, copies and removes them. The blocks have the whole height. The file tree is closed at the beginning, and `ui.files: "closed"` does the same for other types. New command: `files`.

## 0.3.1

### Patch Changes

- [`ed9e7ba`](https://github.com/openpatch/codebude/commit/ed9e7baf67a4ad27dba1737de545f78496f56d54) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - On phones, the full-page IDE opens with more space for code. Long lines wrap, the file tree starts closed unless saved open, and you can drag the divider to resize the bottom panel or tap the active tab to fold it. Stage projects keep the console closed until they print output.
  
  On narrow screens, the EV3 simulator places its keypad beside the robot world to leave room for the blocks.

## 0.3.0

### Minor Changes

- [`b9e649c`](https://github.com/openpatch/codebude/commit/b9e649cfd27456c8046907049e930842805c8bda) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - In the full-page IDE, the class diagram and the live objects are panels below the editor instead of views beside it, so the stage and the reference stay visible while they are open. The view menu offers them as panels.

### Patch Changes

- [`29a928a`](https://github.com/openpatch/codebude/commit/29a928a101e543f8cfac8398fc152525b5c513c4) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Codebude’s original code is now available under the MIT license. Third-party components retain their own licenses.

- [`b9e649c`](https://github.com/openpatch/codebude/commit/b9e649cfd27456c8046907049e930842805c8bda) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - The start page frame scrolls as a whole, with a sticky header; a new page begins at the top. On phones, the footer's margin leaves room for the places at the bottom.

## 0.2.0

### Minor Changes

- [`b17beca`](https://github.com/openpatch/codebude/commit/b17beca174a2fffbac54f9649fbe882d36ec16cf) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - The embedded IDE closes tabs instead of deleting files, keeps new, upload, rename and remove in the file tree, scrolls the tabs with the mouse wheel and opens files marked `data-open` as tabs at once; the main file always starts open. The show-tree icon has horizontal padding, and the file tree is always available, even without folders.

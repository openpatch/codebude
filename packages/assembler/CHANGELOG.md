# @code-bude/assembler

## 0.3.1

### Patch Changes

- [`e405240`](https://github.com/openpatch/codebude/commit/e40524002df44b2d970194475d02e7662c0360dc) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Dark mode in the compact layout: the mini PC of assembler can be read again, and the stages of EV3, Blockflow and Calliope mini are no longer on a light background.

## 0.3.0

### Minor Changes

- [`48aac46`](https://github.com/openpatch/codebude/commit/48aac46b26a74118ccdb9f4833be06540fb3c629) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - A new type of project: assembler for a mini PC with one accumulator, 4096 cells and a screen of 32 × 32 pixels. The registers and the memory can be watched, at any speed, command by command or in the phases fetch, decode and execute. With breakpoints, explained mistakes, completion, keys, input and output, and six examples from one pixel to Snake. A program can be exported as a `.gb` file, which runs in emulators of the Game Boy.

- [`4f90336`](https://github.com/openpatch/codebude/commit/4f90336f5fff7a76657682d4342b0eb7c2bcea46) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Each type of project says which panels it has on a full page, and can bring its own. The memory of the mini PC is now a panel below, which stays open while a program is run step by step. Projects with blocks no longer have a list of problems: mistakes are written to the console. Robots and the Calliope show the file tree only from the second file on. New attributes: `panels="console"` leaves out panels, `file-tree="none"` the file tree.

### Patch Changes

- [`419a1e7`](https://github.com/openpatch/codebude/commit/419a1e75b2877f94375bdd2f9601c351b690ee9d) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Projects with sprites show their stage beside other content and in the layout "player", where it had no height. On phones, an empty console no longer opens over websites, SQL, Typst and models when they start. The arrow keys on the screen no longer cover the registers of the mini PC.

# @code-bude/ide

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

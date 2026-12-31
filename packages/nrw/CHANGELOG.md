# @code-bude/jaja-nrw

## 0.3.0

### Minor Changes

- [`f52b4bf`](https://github.com/openpatch/codebude/commit/f52b4bffc3d2f891caae56d5e9567ed4eb971b02) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Java programs can build windows with buttons, labels, text fields, text areas and lists using the new `ui` library. Windows follow the IDE theme and rows wrap on small screens.
  
  The NRW classes `Client`, `Server` and `Connection` simulate a network in the browser, including in embedded projects. Teachers can enable networking for an assignment so students in the same class can connect across devices.
  
  `DatabaseConnector` and `QueryResult` let Java programs query SQLite databases in the browser and in offline exports. The Messenger and SQLite examples show how to get started.

### Patch Changes

- [`154c8e7`](https://github.com/openpatch/codebude/commit/154c8e7b384dc51c6819c64e86523fe7da8a613f) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Keep UI selection and teardown state consistent, deliver TextArea change events, apply classroom network simulation on the sender, protect replacement connections during cleanup, and preserve SQLite column types while rejecting multi-statement input before execution.

## 0.2.1

### Patch Changes

- [`29a928a`](https://github.com/openpatch/codebude/commit/29a928a101e543f8cfac8398fc152525b5c513c4) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Codebude’s original code is now available under the MIT license. Third-party components retain their own licenses.

## 0.2.0

### Minor Changes

- [`b17beca`](https://github.com/openpatch/codebude/commit/b17beca174a2fffbac54f9649fbe882d36ec16cf) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - The embedded IDE closes tabs instead of deleting files, keeps new, upload, rename and remove in the file tree, scrolls the tabs with the mouse wheel and opens files marked `data-open` as tabs at once; the main file always starts open. The show-tree icon has horizontal padding, and the file tree is always available, even without folders.

# @code-bude/jaja-ui

## 0.2.0

### Minor Changes

- [`f52b4bf`](https://github.com/openpatch/codebude/commit/f52b4bffc3d2f891caae56d5e9567ed4eb971b02) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Java programs can build windows with buttons, labels, text fields, text areas and lists using the new `ui` library. Windows follow the IDE theme and rows wrap on small screens.
  
  The NRW classes `Client`, `Server` and `Connection` simulate a network in the browser, including in embedded projects. Teachers can enable networking for an assignment so students in the same class can connect across devices.
  
  `DatabaseConnector` and `QueryResult` let Java programs query SQLite databases in the browser and in offline exports. The Messenger and SQLite examples show how to get started.

### Patch Changes

- [`154c8e7`](https://github.com/openpatch/codebude/commit/154c8e7b384dc51c6819c64e86523fe7da8a613f) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - Keep UI selection and teardown state consistent, deliver TextArea change events, apply classroom network simulation on the sender, protect replacement connections during cleanup, and preserve SQLite column types while rejecting multi-statement input before execution.

## 0.1.0

### Minor Changes

- Initial release: DOM-based UI components (Window, Label, Button,
  TextField, TextArea, ListView) with event handling via overridable
  methods and listener interfaces.

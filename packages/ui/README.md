# @code-bude/jaja-ui

Simple DOM-based UI components for the Java runtime `@code-bude/jaja`.
A window, labels, buttons, text fields, text areas and lists — rendered as
HTML elements in the browser. Designed for teaching event-driven programming
and graphical user interfaces.

```js
import { Jaja } from "@code-bude/jaja";
import ui from "@code-bude/jaja-ui";

const jaja = new Jaja({ libraries: [ui] });
```

```java
import ui.*;

Window window = new Window("Messenger", 400, 300);

Label title = new Label("Messages:");
window.add(title);

TextArea history = new TextArea(10, 30);
history.setEditable(false);
window.add(history);

TextField input = new TextField(20);

Button send = new Button("Send") {
  public void onClick() {
    history.appendLine(input.getText());
    input.setText("");
  }
};
window.addRow(input, send);

window.show();
```

## Components

| Class | Purpose |
|---|---|
| `Window` | Top-level window with vertical stacking and optional rows |
| `Label` | Static text (label) |
| `Button` | Clickable button |
| `TextField` | Single-line text input |
| `TextArea` | Multi-line text display/input |
| `ListView` | Selectable list of entries |

Use `window.add(component)` to stack components vertically. Use
`window.addRow(input, send)` to place them side by side. Text fields share
the available space and rows wrap on small screens. Multiple windows sit
side by side when they fit. In Codebude the controls follow the IDE theme.

## Event handling

Two patterns, both valid — the first is simplest, the second teaches interfaces:

**Override the event method:**
```java
Button button = new Button("Click") {
  public void onClick() { /* ... */ }
};
```

**Register a listener interface:**
```java
button.setClickListener(new ClickListener() {
  public void onClick() { /* ... */ }
});
```

Event methods: `Button.onClick()`, `TextField.onTextChanged()`,
`TextArea.onTextChanged()`, `ListView.onSelectionChanged()`.
Listener interfaces: `ClickListener`, `ChangeListener`, `SelectionListener`.

[Codebude](https://github.com/openpatch/codebude) · [MIT](https://github.com/openpatch/codebude/blob/main/LICENSE)

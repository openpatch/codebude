// node playground/ui-test.mjs: ui library in the real IDE with DOM components.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { serve } from "./server.mjs";

const server = await serve(0);
const browser = await chromium.launch();
const page = await browser.newPage();
page.setDefaultTimeout(10000);
const errors = [];
page.on("pageerror", error => errors.push(error.message));
await page.goto(`http://127.0.0.1:${server.address().port}/app/`);
await page.waitForSelector("html[data-ready]");
await page.evaluate(async () => {
  await import("./standalone/codebude-ide.js");
  document.body.innerHTML = "";
  const ide = document.createElement("codebude-ide");
  ide.setAttribute("libraries", "ui nrw");
  ide.setAttribute("lang", "en");
  ide.style.height = "600px";
  document.body.append(ide);
});

async function run(source) {
  await page.evaluate(code => {
    const ide = document.querySelector("codebude-ide");
    ide.stop();
    ide.open({ files: { "Main.java": code } });
  }, source);
  await page.waitForFunction(() => document.querySelector("codebude-ide").state.ready);
  await page.evaluate(() => document.querySelector("codebude-ide").run());
  await page.locator("#stage").waitFor();
}
async function says(text) {
  try {
    await page.waitForFunction(text => document.querySelector("codebude-ide").state.console.includes(text), text);
  } catch (error) {
    console.log("IDE state at timeout", await page.evaluate(() => document.querySelector("codebude-ide").state));
    console.log("page errors", errors);
    throw error;
  }
}

// ---- basic components render as DOM elements ----
await run(`import ui.*;
public class Main {
  public static void main(String[] args) {
    Window window = new Window("My Window", 400, 300);
    window.add(new Label("Hello World"));
    window.add(new Button("Click me"));
    TextField field = new TextField("Type here", 20);
    window.add(field);
    window.show();
    System.out.println("ready");
  }
}`);
await says("ready");

const stage = page.locator("#stage");
await stage.locator("text=My Window").waitFor();
await stage.locator("text=Hello World").waitFor();
await stage.locator("button:has-text('Click me')").waitFor();
await stage.locator("input").waitFor();
assert.equal(await stage.locator("input").inputValue(), "Type here");
console.log("ok      window, label, button and text field render as DOM");

// ---- button click calls back into Java ----
await run(`import ui.*;
public class Main {
  public static void main(String[] args) {
    Window window = new Window("Click Test", 300, 200);
    Label label = new Label("Not clicked yet");
    window.add(label);
    Button button = new Button("Click") {
      public void onClick() {
        label.setText("Clicked!");
        System.out.println("button-clicked");
      }
    };
    window.add(button);
    window.show();
  }
}`);
await stage.locator("button:has-text('Click')").waitFor();
await stage.locator("button:has-text('Click')").click();
await says("button-clicked");
await stage.locator("text=Clicked!").waitFor();
console.log("ok      button click calls onClick() and updates the label");

// ---- listener interface works too ----
await run(`import ui.*;
public class Main {
  public static void main(String[] args) {
    Window window = new Window("Listener Test", 300, 200);
    TextArea area = new TextArea(5, 30, false);
    window.add(area);
    Button button = new Button("Add");
    button.setClickListener(new ClickListener() {
      public void onClick() {
        area.appendLine("Entry");
        System.out.println("listener-fired");
      }
    });
    window.add(button);
    window.show();
  }
}`);
await stage.locator("button:has-text('Add')").waitFor();
await stage.locator("button:has-text('Add')").click();
await says("listener-fired");
await page.waitForFunction(() => {
  const ta = document.querySelector("codebude-ide").shadowRoot.querySelector("#stage textarea");
  return ta && ta.value.includes("Entry");
});
console.log("ok      ClickListener interface fires and appends to text area");

// ---- list selection ----
await run(`import ui.*;
public class Main {
  public static void main(String[] args) {
    Window window = new Window("List Test", 300, 200);
    ListView list = new ListView() {
      public void onSelectionChanged() {
        System.out.println("selected: " + getSelectedItem());
      }
    };
    list.add("Red");
    list.add("Green");
    list.add("Blue");
    window.add(list);
    window.show();
  }
}`);
await stage.locator("select").waitFor();
await stage.locator("select").selectOption("1");
await says("selected: Green");
console.log("ok      list selection calls onSelectionChanged()");

// ---- list selection stays synchronized across mutations ----
await run(`import ui.*;
public class Main {
  public static void main(String[] args) {
    Window window = new Window("List mutations", 300, 250);
    ListView list = new ListView() {
      public void onSelectionChanged() {
        System.out.println("list-event=" + getSelectedIndex() + ":" + getSelectedItem());
      }
    };
    list.add("a"); list.add("b"); list.add("c");
    window.add(list);
    window.add(new Button("Add") { public void onClick() {
      list.add("d");
      System.out.println("add=" + list.getSelectedIndex() + ":" + list.getSelectedItem());
    }});
    window.add(new Button("Remove") { public void onClick() {
      list.remove(0);
      System.out.println("remove=" + list.getSelectedIndex() + ":" + list.getSelectedItem());
    }});
    window.add(new Button("Select") { public void onClick() {
      list.setSelectedIndex(1);
      System.out.println("select=" + list.getSelectedIndex() + ":" + list.getSelectedItem());
    }});
    window.add(new Button("Clear") { public void onClick() {
      list.clear(); list.add("x"); list.add("y");
      System.out.println("clear=" + list.getSelectedIndex() + ":" + list.getSelectedItem());
    }});
    window.show();
    System.out.println("ready");
  }
}`);
await says("ready");
await stage.locator("select").selectOption("1");
await says("list-event=1:b");
await stage.getByRole("button", { name: "Add", exact: true }).click();
await says("add=1:b");
assert.equal(await stage.locator("select").inputValue(), "1", "adding preserves a user selection");
await stage.getByRole("button", { name: "Remove", exact: true }).click();
await says("remove=0:b");
assert.equal(await stage.locator("select").inputValue(), "0", "removing an earlier row preserves the selected item");
await stage.getByRole("button", { name: "Select", exact: true }).click();
await says("select=1:c");
await stage.getByRole("button", { name: "Clear", exact: true }).click();
await says("clear=-1:null");
assert.equal(await stage.locator("select").evaluate(el => el.selectedIndex), -1, "clear resets the DOM selection");
console.log("ok      list selection stays synchronized across add, remove and clear");

// ---- text field input ----
await run(`import ui.*;
public class Main {
  public static void main(String[] args) {
    Window window = new Window("Text Test", 300, 200);
    Label label = new Label("...");
    window.add(label);
    TextField field = new TextField(20) {
      public void onTextChanged() {
        label.setText("Text: " + getText());
      }
    };
    window.add(field);
    window.show();
  }
}`);
await stage.locator("input").waitFor();
await stage.locator("input").fill("Hello");
await stage.locator("text=Text: Hello").waitFor();
console.log("ok      text field input calls onTextChanged()");

// ---- editable text area input ----
await run(`import ui.*;
public class Main {
  public static void main(String[] args) {
    Window window = new Window("Text area events", 300, 200);
    TextArea area = new TextArea(4, 20, true) {
      public void onTextChanged() {
        System.out.println("area-override=" + getText());
      }
    };
    area.setChangeListener(new ChangeListener() {
      public void onChange() {
        System.out.println("area-listener=" + area.getText());
      }
    });
    window.add(area);
    window.show();
    System.out.println("ready");
  }
}`);
await says("ready");
await stage.locator("textarea").fill("Hello");
await says("area-override=Hello");
await says("area-listener=Hello");
console.log("ok      editable text area calls override and ChangeListener");

// A row shares one line when there is room, honors setWidth, and wraps
// without hiding long controls when the available space gets smaller.
await run(`import ui.*;
public class Main {
  public static void main(String[] args) {
    Window window = new Window("Layout", 400, 200);
    TextField field = new TextField(50);
    field.setWidth(160);
    window.addRow(field, new Button("Check answer"));
    window.show();
  }
}`);
const row = stage.locator(".ui-row");
await row.waitFor();
const positions = () => row.evaluate(el => [...el.children].map(c => c.getBoundingClientRect()));
const [input, button] = await positions();
assert.equal(input.width, 160);
assert.equal(input.top, button.top);
assert.ok(input.right < button.left);
assert.equal(await stage.locator(".soft").count(), 0);
const paper = () => stage.locator(".ui-window").evaluate(el => getComputedStyle(el).backgroundColor);
await page.evaluate(() => document.querySelector("codebude-ide").setAttribute("theme", "light"));
const light = await paper();
await page.evaluate(() => document.querySelector("codebude-ide").setAttribute("theme", "dark"));
assert.notEqual(await paper(), light);
await page.setViewportSize({ width: 300, height: 700 });
const [narrowInput, narrowButton] = await positions();
assert.ok(narrowInput.bottom < narrowButton.top);
assert.ok(await stage.evaluate(el => el.scrollWidth <= el.clientWidth));
await page.setViewportSize({ width: 1280, height: 720 });
console.log("ok      UI rows respect widths, wrap, and follow the IDE theme");

// Type across several frames to catch a window losing keyboard focus.
const messenger = new URL("../platform/server/src/web/examples/messenger/Main.java", import.meta.url);
await run(readFileSync(messenger, "utf8"));
for (const [index, name, text] of [[0, "Alice", "Hello"], [1, "Bob", "Hi"]]) {
  const field = stage.locator("input").nth(index);
  await field.click();
  await page.keyboard.type(text, { delay: 40 });
  assert.equal(await field.inputValue(), text);
  await stage.getByRole("button", { name: "Send", exact: true }).nth(index).click();
  await page.waitForFunction(line => {
    const areas = document.querySelector("codebude-ide").shadowRoot.querySelectorAll("#stage textarea");
    return areas.length === 2 && [...areas].every(area => area.value.endsWith(line));
  }, name + ": " + text);
}
console.log("ok      Messenger broadcasts both clients' messages via the NRW server");

await page.evaluate(() => document.querySelector("codebude-ide").stop());
await browser.close();
server.close();
server.closeAllConnections();
assert.deepEqual(errors, []);
console.log("ui browser: all right");

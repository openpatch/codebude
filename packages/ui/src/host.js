// The browser side of the ui library: DOM components, input, and the callback loop.
import { style } from "./style.js";

const HOST = "ui.internal.UiHost.";
/** Milliseconds of Java callback work per animation frame. */
const STEP = 40;

/**
 * The browser half of the ui library. Java owns the components and calls the
 * natives below; this object owns DOM elements, event listeners and the
 * callback coroutines that deliver user input back into Java.
 */
export function create(session) {
  let J = null;
  let host = null;
  let root = null;
  let shown = false;
  let ended = false;
  let nextId = 1;
  const components = new Map();
  const windows = new Map();
  const tasks = new Set();

  // ---- native method implementations (called from Java) ----

  const natives = {
    [HOST + "registerNative"](id, target) {
      const c = components.get(id);
      if (c) c.java = target;
    },

    [HOST + "createWindow"](title, width, height) {
      const id = nextId++;
      const win = { id, title, width, height, visible: false, element: null, titleElement: null, body: null, components: [] };
      if (typeof document !== "undefined") buildWindow(win);
      windows.set(id, win);
      return id;
    },

    [HOST + "createLabel"](text) {
      const id = nextId++;
      const c = { id, type: "label", text, element: null, java: null };
      if (typeof document !== "undefined") buildLabel(c);
      components.set(id, c);
      return id;
    },

    [HOST + "createButton"](label) {
      const id = nextId++;
      const c = { id, type: "button", text: label, element: null, java: null };
      if (typeof document !== "undefined") buildButton(c);
      components.set(id, c);
      return id;
    },

    [HOST + "createTextField"](text, columns) {
      const id = nextId++;
      const c = { id, type: "textfield", text, columns, element: null, java: null };
      if (typeof document !== "undefined") buildTextField(c);
      components.set(id, c);
      return id;
    },

    [HOST + "createTextArea"](rows, columns, editable) {
      const id = nextId++;
      const c = { id, type: "textarea", rows, columns, editable, element: null, java: null };
      if (typeof document !== "undefined") buildTextArea(c);
      components.set(id, c);
      return id;
    },

    [HOST + "createList"]() {
      const id = nextId++;
      const c = { id, type: "list", items: [], selected: -1, element: null, java: null };
      if (typeof document !== "undefined") buildList(c);
      components.set(id, c);
      return id;
    },

    [HOST + "destroy"](id) {
      const win = windows.get(id);
      if (win) {
        for (const c of win.components) {
          c.element?.remove();
          components.delete(c.id);
        }
        win.components.length = 0;
        win.element?.remove();
        windows.delete(id);
        updateRoot();
        return;
      }
      const c = components.get(id);
      if (c) {
        c.element?.remove();
        components.delete(id);
        for (const other of windows.values()) other.components = other.components.filter(x => x !== c);
      }
    },

    [HOST + "setTitle"](id, title) {
      const win = windows.get(id);
      if (!win) return;
      win.title = title;
      if (win.titleElement) win.titleElement.textContent = title;
    },

    [HOST + "addToWindow"](windowId, componentId) {
      addComponents(windowId, [componentId], false);
    },

    [HOST + "addRow"](windowId, componentIds) {
      addComponents(windowId, componentIds, true);
    },

    [HOST + "showWindow"](id) {
      const win = windows.get(id);
      if (!win) return;
      win.visible = true;
      if (win.element) win.element.hidden = false;
      ensureScreen();
    },

    [HOST + "hideWindow"](id) {
      const win = windows.get(id);
      if (!win) return;
      win.visible = false;
      if (win.element) win.element.hidden = true;
    },

    [HOST + "setVisible"](id, visible) {
      const c = components.get(id);
      if (c?.element) c.element.hidden = !visible;
    },

    [HOST + "setBounds"](id, width, height) {
      const c = components.get(id);
      if (!c?.element) return;
      if (width > 0) {
        c.element.style.width = width + "px";
        c.element.classList.add("ui-fixed-width");
      }
      if (height > 0) c.element.style.height = height + "px";
    },

    [HOST + "setText"](id, text) {
      const c = components.get(id);
      const win = windows.get(id);
      if (win) { win.title = text; if (win.titleElement) win.titleElement.textContent = text; return; }
      if (!c) return;
      c.text = text;
      if (!c.element) return;
      if (c.type === "label" || c.type === "button") c.element.textContent = text;
      else if (c.type === "textfield" || c.type === "textarea") c.element.value = text;
    },

    [HOST + "getText"](id) {
      const c = components.get(id);
      if (!c) return "";
      if (c.element && (c.type === "textfield" || c.type === "textarea")) return c.element.value;
      return c.text ?? "";
    },

    [HOST + "setEditable"](id, editable) {
      const c = components.get(id);
      if (!c) return;
      c.editable = editable;
      if (c.element) c.element.readOnly = !editable;
    },

    [HOST + "appendLine"](id, line) {
      const c = components.get(id);
      if (!c) return;
      const current = c.element ? c.element.value : (c.text ?? "");
      const next = current ? current + "\n" + line : line;
      if (c.element) c.element.value = next;
      c.text = next;
      // scroll to the bottom
      if (c.element) c.element.scrollTop = c.element.scrollHeight;
    },

    [HOST + "setItems"](id, items) {
      const c = components.get(id);
      if (!c) return;
      c.items = Array.from(items);
      if (c.selected >= c.items.length) c.selected = c.items.length ? c.items.length - 1 : -1;
      if (!c.element) return;
      c.element.innerHTML = "";
      c.items.forEach((item, index) => {
        const option = document.createElement("option");
        option.value = String(index);
        option.textContent = item;
        c.element.append(option);
      });
      c.element.selectedIndex = c.selected;
    },

    [HOST + "setSelectedIndex"](id, index) {
      const c = components.get(id);
      if (!c) return;
      c.selected = index;
      if (c.element) c.element.selectedIndex = index;
    },
  };

  // ---- DOM builders ----

  function addComponents(windowId, ids, row) {
    const win = windows.get(windowId);
    if (!win) return;
    let parent = win.body;
    if (row && parent) {
      parent = document.createElement("div");
      parent.className = "ui-row";
      win.body.append(parent);
    }
    for (const id of ids) {
      const c = components.get(id);
      if (!c) continue;
      // A component has one owner; moving it also removes stale window bookkeeping.
      for (const other of windows.values()) other.components = other.components.filter(x => x !== c);
      win.components.push(c);
      if (parent && c.element) parent.append(c.element);
    }
  }

  function buildWindow(win) {
    const el = document.createElement("div");
    el.className = "ui-window";
    el.hidden = true;
    el.style.width = win.width + "px";

    const title = document.createElement("div");
    title.className = "ui-title";
    title.setAttribute("role", "heading");
    title.setAttribute("aria-level", "2");
    title.textContent = win.title;
    const body = document.createElement("div");
    body.className = "ui-body";
    el.append(title, body);

    win.element = el;
    win.titleElement = title;
    win.body = body;
  }

  function buildLabel(c) {
    const el = document.createElement("div");
    el.className = "ui-label";
    el.textContent = c.text;
    c.element = el;
  }

  function buildButton(c) {
    const el = document.createElement("button");
    el.type = "button";
    el.textContent = c.text;
    el.addEventListener("click", () => queueClick(c.id));
    c.element = el;
  }

  function buildTextField(c) {
    const el = document.createElement("input");
    el.type = "text";
    el.value = c.text;
    el.size = c.columns;
    el.addEventListener("input", () => queueText(c.id));
    c.element = el;
  }

  function buildTextArea(c) {
    const el = document.createElement("textarea");
    el.rows = c.rows;
    el.cols = c.columns;
    el.readOnly = !c.editable;
    el.addEventListener("input", () => queueText(c.id));
    c.element = el;
  }

  function buildList(c) {
    const el = document.createElement("select");
    el.size = 5;
    el.addEventListener("change", () => queueSelect(c.id, el.selectedIndex));
    c.element = el;
  }

  // ---- callbacks into Java (as pausable coroutine tasks) ----

  function invoke(name, ...args) {
    const pausable = host?.[name + "$$g"];
    if (pausable) return pausable.apply(host, args);
    return (function* () { host[name](...args); })();
  }

  function addTask(task) {
    tasks.add(task);
    return task;
  }

  function queueClick(id) {
    addTask({ name: "ui: click", gen: invoke("click$int", id), frames: [], wake: 0 });
  }

  function queueText(id) {
    addTask({ name: "ui: text", gen: invoke("text$int", id), frames: [], wake: 0 });
  }

  function queueSelect(id, index) {
    const c = components.get(id);
    if (c) c.selected = index;
    addTask({ name: "ui: select", gen: invoke("select$int$int", id, index), frames: [], wake: 0 });
  }

  // ---- screen management ----

  function updateRoot() {
    if (typeof document === "undefined") return;
    const visible = [...windows.values()].filter(w => w.visible);
    if (!root && visible.length) {
      root = document.createElement("div");
      root.className = "jaja-ui";
      const sheet = document.createElement("style");
      sheet.textContent = style;
      root.append(sheet);
    }
    if (!root) return;
    // re-append visible windows in order
    for (const win of visible) if (win.element) root.append(win.element);
  }

  function ensureScreen() {
    if (typeof document === "undefined") return;
    updateRoot();
    if (root && !shown) {
      shown = true;
      let width = 1, height = 1;
      for (const win of windows.values()) {
        if (!win.visible) continue;
        width = Math.max(width, win.width);
        height += win.height;
      }
      session.show(root, { width, height });
    }
  }

  // ---- the library part ----

  return {
    natives,

    begin(module) {
      J = module;
      host = J.ui_internal_UiHost;
      host?.$clinit?.();
    },

    get active() {
      return !ended && (tasks.size > 0 || [...windows.values()].some(w => w.visible));
    },

    frame(timestamp) {
      if (ended) return;
      for (const task of [...tasks]) {
        if (timestamp < task.wake) continue;
        if (session.advance(task, STEP)) tasks.delete(task);
        if (session.paused) break;
      }
    },

    roots: () => [...components.values()].map(c => c.java).filter(Boolean),

    describe(object) {
      const c = [...components.values()].find(c => c.java === object);
      if (!c) return [];
      return [["Type", c.type], ["Id", String(c.id)]];
    },

    end() {
      ended = true;
      tasks.clear();
    },

    dispose() {
      this.end();
      for (const c of components.values()) c.element?.remove();
      for (const w of windows.values()) w.element?.remove();
      components.clear();
      windows.clear();
      root?.remove();
      root = null;
      shown = false;
      host = J = null;
    },

    /** Headless tests and debugging: a snapshot of a component's state. */
    inspect(id) {
      const c = components.get(id) ?? windows.get(id);
      if (!c) return null;
      return { ...c, element: undefined, java: undefined, body: undefined, titleElement: undefined };
    },
  };
}

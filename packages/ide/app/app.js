// The full-page app: a start page, menus, and several projects in this browser's IndexedDB. The IDE itself is <jaja-ide layout="page">.
import { readProject } from "./standalone/jaja-ide.js";
import { templates } from "./templates.js";

const $ = id => document.getElementById(id);
const settings = {
  get: (name, otherwise) => { try { return localStorage["jaja-app/" + name] ?? otherwise; } catch { return otherwise; } },
  set: (name, value) => { try { localStorage["jaja-app/" + name] = value; } catch { } },
};
const words = {
  en: {
    subtitle: "Java in your browser: games, diagrams and tests. Nothing to install.", newCard: "Start from an example or an empty project", openCard: "ZIP from Jaja, BlueJ, VS Code or any folder",
    yours: "Your projects", examples: "Examples", changed: time => `Last changed ${time}`,
    file: "File", editMenu: "Edit", run: "Run", view: "View", help: "Help",
    new: "New project …", open: "Open project (ZIP) …", all: "All projects", rename: "Rename project …", copy: "Duplicate project", export: "Export as ZIP", share: "Copy link to this project", reset: "Discard all changes …", delete: "Delete project …",
    undo: "Undo", redo: "Redo", find: "Find", newFile: "New file …", upload: "Upload files …", renameFile: "Rename file …", removeFile: "Delete file …",
    start: "Run", test: "Run tests", pause: "Pause", resume: "Continue", over: "Step over", into: "Step into", out: "Step out", stop: "Stop",
    code: "Code", both: "Code and stage", visual: "Stage only", stage: "Stage", classes: "Class diagram", objects: "Objects", dark: "Dark theme", other: "Deutsch", larger: "Larger code", smaller: "Smaller code", full: "Full screen",
    docs: "Documentation", keys: "Keyboard shortcuts", themeName: "Theme",
    keysText: "F5 or Ctrl+Enter: run\nCtrl+Space: complete\nF9: breakpoint\nCtrl+Z, Ctrl+Y: undo, redo\nCtrl+F: find\nEscape, then Tab: leave the editor",
    cancel: "Cancel", create: "Create", name: "Name", ok: "OK", newTitle: "New project", untitled: "My project", copyOf: n => `${n} (copy)`, deleteQuestion: n => `Delete "${n}"? This cannot be undone.`,
    shared: "The link is in the clipboard. Whoever opens it gets a copy of the text files.", tooLong: "This project is too large for a link. Export it as ZIP instead.", sharedName: "Shared project", badLink: "This link is damaged.",
    noArchive: "This is not a ZIP archive with Java files.", saved: "Your projects are saved in this browser by themselves.", noStore: "This browser does not keep projects. Export yours before you close the page.",
  },
  de: {
    subtitle: "Java in deinem Browser: Spiele, Diagramme und Tests. Nichts zu installieren.", newCard: "Mit einem Beispiel oder leer beginnen", openCard: "ZIP aus Jaja, BlueJ, VS Code oder von einem Ordner",
    yours: "Deine Projekte", examples: "Beispiele", changed: time => `Zuletzt geändert: ${time}`,
    file: "Datei", editMenu: "Bearbeiten", run: "Ausführen", view: "Ansicht", help: "Hilfe",
    new: "Neues Projekt …", open: "Projekt öffnen (ZIP) …", all: "Alle Projekte", rename: "Projekt umbenennen …", copy: "Projekt duplizieren", export: "Als ZIP exportieren", share: "Link zu diesem Projekt kopieren", reset: "Alle Änderungen verwerfen …", delete: "Projekt löschen …",
    undo: "Rückgängig", redo: "Wiederholen", find: "Suchen", newFile: "Neue Datei …", upload: "Dateien hochladen …", renameFile: "Datei umbenennen …", removeFile: "Datei löschen …",
    start: "Starten", test: "Tests starten", pause: "Pause", resume: "Weiter", over: "Schritt darüber", into: "Schritt hinein", out: "Schritt heraus", stop: "Stopp",
    code: "Code", both: "Code und Bühne", visual: "Nur Bühne", stage: "Bühne", classes: "Klassendiagramm", objects: "Objekte", dark: "Dunkles Design", other: "English", larger: "Code größer", smaller: "Code kleiner", full: "Vollbild",
    docs: "Dokumentation", keys: "Tastenkürzel", themeName: "Design",
    keysText: "F5 oder Strg+Enter: starten\nStrg+Leertaste: ergänzen\nF9: Haltepunkt\nStrg+Z, Strg+Y: rückgängig, wiederholen\nStrg+F: suchen\nEscape, dann Tab: den Editor verlassen",
    cancel: "Abbrechen", create: "Anlegen", name: "Name", ok: "OK", newTitle: "Neues Projekt", untitled: "Mein Projekt", copyOf: n => `${n} (Kopie)`, deleteQuestion: n => `„${n}“ löschen? Das lässt sich nicht rückgängig machen.`,
    shared: "Der Link ist in der Zwischenablage. Wer ihn öffnet, bekommt eine Kopie der Textdateien.", tooLong: "Dieses Projekt ist zu groß für einen Link. Exportiere es stattdessen als ZIP.", sharedName: "Geteiltes Projekt", badLink: "Dieser Link ist beschädigt.",
    noArchive: "Das ist kein ZIP-Archiv mit Java-Dateien.", saved: "Deine Projekte werden in diesem Browser von selbst gespeichert.", noStore: "Dieser Browser bewahrt keine Projekte auf. Exportiere dein Projekt, bevor du die Seite schließt.",
  },
};
let language = settings.get("language", /^de\b/i.test(navigator.language) ? "de" : "en"), theme = settings.get("theme", matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"), size = Number(settings.get("size", matchMedia("(pointer: coarse)").matches ? 16 : 14)), T = words[language];

// ---- projects: { id, name, files, assets, changes, time }. `files` and `assets` are how it began, `changes` what became of it.
const memory = new Map();
const database = await new Promise(resolve => {
  try {
    const request = indexedDB.open("jaja-app", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("projects", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = request.onblocked = () => resolve(null);
  } catch { resolve(null); }
});
const ask = (mode, job) => new Promise((resolve, reject) => {
  const request = job(database.transaction("projects", mode).objectStore("projects"));
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
const store = {
  all: async () => database ? ask("readonly", s => s.getAll()) : [...memory.values()],
  put: async p => database ? ask("readwrite", s => s.put(p)) : void memory.set(p.id, p),
  delete: async id => database ? ask("readwrite", s => s.delete(id)) : void memory.delete(id),
};
let projects = await store.all(), current = null, ide = null;

const freeName = name => {
  let free = name;
  for (let i = 2; projects.some(p => p.name === free); i++) free = `${name} ${i}`;
  return free;
};

async function addProject(name, { files, assets = {}, changes = null }) {
  const project = { id: crypto.randomUUID(), name: freeName(name), files, assets, changes, time: Date.now() };
  projects.push(project);
  navigator.storage?.persist?.().catch(() => { }); // asks the browser not to clear them away
  await store.put(project);
  openProject(project);
}

function openProject(project) {
  closeProject();
  current = project;
  settings.set("project", project.id);
  ide = document.createElement("jaja-ide");
  ide.setAttribute("layout", "page");
  ide.setAttribute("name", project.name);
  ide.storage = {
    load: () => project.changes,
    save(changes) {
      if (!projects.includes(project)) return; // deleted
      project.changes = changes;
      project.time = Date.now();
      return store.put(project);
    },
  };
  $("start").hidden = true;
  $("work").hidden = false;
  look();
  // the examples' pictures lie next to this file
  const assets = Object.fromEntries(Object.entries(project.assets).map(([path, from]) => [path, typeof from === "string" ? new URL(from, import.meta.url).href : from]));
  ide.open({ files: project.files, assets });
  $("work").append(ide);
}

function closeProject() {
  ide?.remove(); // saves
  ide = current = null;
}

function showStart() {
  closeProject();
  settings.set("project", "");
  $("work").hidden = true;
  $("start").hidden = false;
  look();
}

async function openArchive(file) {
  const found = await readProject(file);
  if (!found) return toast(T.noArchive);
  await addProject(file.name.replace(/\.zip$/i, "") || T.untitled, found);
}

const addExample = t => addProject(t.name[language], t);

async function newProject() {
  const answer = await dialog({ title: T.newTitle, name: freeName(T.untitled), kinds: true, ok: T.create });
  if (answer) await addProject(answer.name || T.untitled, templates.find(t => t.id === answer.kind));
}

// ---- links that hold a project
const pack = async text => {
  const bytes = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
  let out = "";
  for (const b of bytes) out += String.fromCharCode(b);
  return btoa(out).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
};
const unpack = async text => new Response(new Blob([Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();

async function share() {
  const link = new URL("#p=" + await pack(JSON.stringify({ n: current.name, f: ide.files })), location.href).href;
  if (link.length > 30000) return toast(T.tooLong);
  try {
    await navigator.clipboard.writeText(link);
    toast(T.shared);
  } catch { await dialog({ title: T.share, name: link }); }
}

/** A link's program becomes a project of its own. It is opened, never started by itself. */
async function openLink() {
  const [, kind, value] = /^#(p|example)=([\w-]+)$/.exec(location.hash) ?? [];
  if (!kind) return false;
  history.replaceState(null, "", location.pathname + location.search);
  if (kind === "example") {
    const example = templates.find(t => t.id === value);
    if (example) await addExample(example);
    return !!example;
  }
  try {
    const { n, f } = JSON.parse(await unpack(value));
    if (!f || typeof f !== "object" || !Object.keys(f).length || Object.entries(f).some(([p, t]) => typeof t !== "string" || p.split("/").some(x => !x || x === ".."))) throw new Error("no project");
    await addProject(String(n || T.sharedName).slice(0, 60), { files: f });
    return true;
  } catch (e) {
    console.warn(e);
    toast(T.badLink);
    return false;
  }
}

// ---- menus
/** [name, action, keys, isChecked]; null is a line. */
const menus = () => {
  const { running, paused, busy } = ide.state, step = kind => () => ide.resume(kind), has = [["start", !busy], ["pause", running && !paused], ["resume", paused], ["over", paused], ["into", paused], ["out", paused], ["stop", running || busy]];
  const command = name => () => ide.command(name), enabled = Object.fromEntries(has);
  return {
    file: [["new", newProject], ["open", () => $("zip").click()], ["all", showStart], null, ["rename", rename], ["copy", copy], ["export", command("export")], ["share", share], null, ["reset", command("reset")], ["delete", remove]],
    editMenu: [["undo", command("undo"), "Ctrl+Z"], ["redo", command("redo"), "Ctrl+Y"], ["find", command("find"), "Ctrl+F"], null, ["newFile", command("new")], ["upload", command("upload")], ["renameFile", command("rename")], ["removeFile", command("remove")]],
    run: [["start", () => ide.run(), "F5"], ["test", () => ide.test()], ["pause", () => ide.pause()], ["resume", step(null)], ["over", step("over")], ["into", step("into")], ["out", step("out")], ["stop", () => ide.stop()]].map(m => [...m, ...m.length < 3 ? [""] : [], null, enabled[m[0]] ?? true]),
    view: [...["code", "both", "visual"].map(a => [a, () => { ide.arrangement = a; }, "", ide.arrangement === a]), null, ...["stage", "classes", "objects"].map(v => [v, () => { ide.view = v; }, "", ide.view === v]), null,
      ["larger", () => resize(1)], ["smaller", () => resize(-1)], ["dark", switchTheme, "", theme === "dark"], ["other", switchLanguage], ["full", () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()]],
    help: [["docs", () => open("../", "_blank", "noopener")], ["keys", () => dialog({ title: T.keys, text: T.keysText, only: true })]],
  };
};

function drawMenus() {
  const bar = document.createElement("div"), cat = Object.assign(document.createElement("img"), { src: new URL("cat.png", import.meta.url).href, alt: "" });
  bar.className = "menus";
  bar.slot = "before";
  bar.role = "menubar";
  const close = () => { for (const b of bar.querySelectorAll("[aria-expanded=true]")) { b.ariaExpanded = "false"; b.nextElementSibling.replaceChildren(); b.nextElementSibling.hidden = true; } };
  const show = (button, first = false) => {
    close();
    const list = button.nextElementSibling;
    list.replaceChildren(...menus()[button.dataset.menu].map(entry => {
      if (!entry) return document.createElement("hr");
      const [name, action, keys = "", checked, enabled = true] = entry, item = document.createElement("button"), hint = document.createElement("kbd");
      item.role = checked === undefined || checked === null ? "menuitem" : "menuitemradio";
      if (item.role === "menuitemradio") item.ariaChecked = String(checked);
      item.disabled = !enabled;
      hint.textContent = keys;
      item.append(T[name], hint);
      item.onclick = () => {
        close();
        action();
      };
      return item;
    }));
    list.hidden = false;
    button.ariaExpanded = "true";
    if (first) list.querySelector("button:enabled")?.focus();
  };
  bar.append(cat, ...["file", "editMenu", "run", "view", "help"].map(id => {
    const box = document.createElement("div"), button = document.createElement("button"), list = document.createElement("div");
    box.className = "menu";
    button.textContent = T[id];
    button.dataset.menu = id;
    button.role = "menuitem";
    button.ariaHasPopup = "menu";
    button.ariaExpanded = "false";
    button.onclick = e => button.ariaExpanded === "true" ? close() : show(button, e.detail === 0);
    button.onpointerenter = e => { if (e.pointerType === "mouse" && bar.querySelector("[aria-expanded=true]")) show(button); };
    list.role = "menu";
    list.hidden = true;
    box.append(button, list);
    return box;
  }));
  bar.onkeydown = e => {
    const heads = [...bar.querySelectorAll("[data-menu]")], open = bar.querySelector("[aria-expanded=true]"), at = heads.indexOf(open ?? document.activeElement);
    const items = [...open?.nextElementSibling.querySelectorAll("button:enabled") ?? []], i = items.indexOf(document.activeElement);
    const next = (list, n) => list[(n + list.length) % list.length];
    if (e.key === "Escape" && open) {
      close();
      open.focus();
    } else if (e.key === "ArrowDown") open ? next(items, i + 1)?.focus() : show(heads[at], true);
    else if (e.key === "ArrowUp" && open) next(items, i < 0 ? -1 : i - 1)?.focus();
    else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      const head = next(heads, at + (e.key === "ArrowRight" ? 1 : -1));
      open ? show(head, true) : head.focus();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };
  bar.addEventListener("focusout", e => { if (e.relatedTarget && !bar.contains(e.relatedTarget)) close(); });
  bar.close = close;
  return bar;
}
addEventListener("pointerdown", e => {
  const bar = document.querySelector(".menus");
  if (bar && !e.composedPath().includes(bar)) bar.close();
});

async function rename() {
  const answer = await dialog({ title: T.rename.replace(" …", ""), name: current.name });
  if (!answer?.name || answer.name === current.name) return;
  current.name = freeName(answer.name);
  await store.put(current);
  ide.setAttribute("name", current.name);
  document.title = `${current.name} – Jaja`;
}
async function copy() {
  const { name, files, assets } = current;
  await addProject(T.copyOf(name), { files, assets, changes: ide.changes });
}
async function remove() {
  if (!await dialog({ title: T.delete.replace(" …", ""), text: T.deleteQuestion(current.name) })) return;
  const { id } = current;
  projects = projects.filter(p => p.id !== id);
  await store.delete(id);
  showStart();
}

// ---- the start page
function drawStart() {
  const make = (name, props = {}, ...children) => {
    const node = Object.assign(document.createElement(name), props);
    node.append(...children);
    return node;
  };
  const card = (title, about, action, className = "") => make("button", { className, onclick: action }, make("b", { textContent: title }), make("small", { textContent: about }));
  const time = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" });
  $("start").replaceChildren(
    make("div", { className: "top" }, make("button", { textContent: T.themeName, onclick: switchTheme }), make("button", { textContent: T.other, onclick: switchLanguage }), make("button", { textContent: T.docs, onclick: () => { location.href = "../"; } })),
    make("header", {}, make("img", { src: new URL("cat.png", import.meta.url).href, alt: "" }), make("h1", { textContent: "Jaja" }), make("p", { textContent: T.subtitle })),
    make("div", { className: "cards" }, card(T.new.replace(" …", ""), T.newCard, newProject, "main"), card(T.open.replace(" …", ""), T.openCard, () => $("zip").click())),
    ...projects.length ? [make("h2", { textContent: T.yours }), make("div", { className: "cards" }, ...[...projects].sort((a, b) => b.time - a.time).map(p => card(p.name, T.changed(time.format(p.time)), () => openProject(p))))] : [],
    make("h2", { textContent: T.examples }), make("div", { className: "cards" }, ...templates.filter(t => t.id !== "empty").map(t => card(t.name[language], t.about[language], () => addExample(t)))),
  );
}

let hiding = 0;
function toast(text) {
  $("toast").textContent = text;
  $("toast").classList.add("shown");
  clearTimeout(hiding);
  hiding = setTimeout(() => $("toast").classList.remove("shown"), 5000);
}

function dialog({ title, text = "", name = null, kinds = false, ok = T.ok, only = false }) {
  const box = document.querySelector("dialog");
  box.querySelector("h1").textContent = title;
  box.querySelector("p").textContent = text;
  $("name-row").hidden = name === null;
  $("name").value = name ?? "";
  $("name-row").firstElementChild.textContent = T.name;
  let typed = false;
  $("name").oninput = () => { typed = true; };
  $("kinds").hidden = !kinds;
  $("kinds").replaceChildren(...!kinds ? [] : templates.map((t, i) => {
    const label = document.createElement("label"), input = Object.assign(document.createElement("input"), { type: "radio", name: "kind", value: t.id, checked: i === 0 }), info = document.createElement("small");
    info.textContent = t.about[language];
    input.onchange = () => { if (!typed) $("name").value = freeName(i ? t.name[language] : T.untitled); };
    label.append(input, t.name[language], info);
    return label;
  }));
  $("cancel").textContent = T.cancel;
  $("cancel").hidden = only;
  $("cancel").onclick = () => box.close("");
  $("ok").textContent = ok;
  box.returnValue = "";
  return new Promise(resolve => {
    box.onclose = () => resolve(box.returnValue === "ok" ? { name: $("name").value.trim(), kind: box.querySelector(":checked")?.value } : null);
    box.showModal();
    if (name !== null) $("name").select();
    else (only ? $("ok") : $("cancel")).focus();
  });
}

// ---- look
function look() {
  T = words[language];
  document.documentElement.lang = language;
  document.documentElement.dataset.theme = theme;
  document.title = current ? `${current.name} – Jaja` : "Jaja";
  if (!ide) return drawStart();
  ide.setAttribute("lang", language);
  ide.setAttribute("theme", theme);
  ide.style.setProperty("--jaja-code-size", size + "px");
  ide.querySelector(".menus")?.remove();
  ide.append(drawMenus());
}
function switchTheme() {
  settings.set("theme", theme = theme === "dark" ? "light" : "dark");
  look();
}
function switchLanguage() {
  settings.set("language", language = language === "de" ? "en" : "de");
  look();
}
function resize(step) {
  settings.set("size", size = Math.min(32, Math.max(9, size + step)));
  look();
}

$("zip").onchange = async e => {
  const [file] = e.target.files;
  e.target.value = "";
  if (file) await openArchive(file);
};
addEventListener("keydown", e => {
  if (e.key === "F5" && !e.ctrlKey && !e.shiftKey && ide) {
    e.preventDefault();
    ide.run();
  } else if (e.key === "s" && (e.ctrlKey || e.metaKey) && !e.altKey) {
    e.preventDefault();
    toast(database ? T.saved : T.noStore);
  }
}, true);
addEventListener("hashchange", openLink);

if (!await openLink()) {
  const last = projects.find(p => p.id === settings.get("project"));
  if (last) openProject(last);
  else showStart();
}
if (!database) toast(T.noStore);
document.documentElement.dataset.ready = "";

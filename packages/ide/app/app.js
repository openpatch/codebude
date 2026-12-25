// The full-page app: a start page, menus, and several projects in this browser's IndexedDB. The IDE itself is <jaja-ide layout="page">.
import { isText, readProject, saveAs, toProject, toText, unzip, withChanges, zip } from "./standalone/jaja-ide.js";
import { Folder, canUseFolders, chooseFolder, newFolder } from "./folder.js";
import { browserStore } from "./store.js";
import { templates } from "./templates.js";

const $ = id => document.getElementById(id);
const make = (name, props = {}, ...children) => {
  const node = Object.assign(document.createElement(name), props);
  node.append(...children);
  return node;
};
const settings = {
  get: (name, otherwise) => { try { return localStorage["jaja-app/" + name] ?? otherwise; } catch { return otherwise; } },
  set: (name, value) => { try { localStorage["jaja-app/" + name] = value; } catch { } },
};
const words = {
  en: {
    subtitle: "Java in your browser: games, diagrams and tests. Nothing to install.", newCard: "Start from an example or an empty project", openCard: "ZIP from Jaja, BlueJ, VS Code or any folder, or .sb3 from Scratch",
    yours: "Your projects", examples: "Examples", changed: time => `Last changed ${time}`,
    file: "File", editMenu: "Edit", run: "Run", view: "View", help: "Help",
    new: "New project …", open: "Open project (ZIP, Scratch) …", all: "All projects", rename: "Rename project …", copy: "Duplicate project", export: "Export project as ZIP", gameHtml: "Export game as HTML file", gameZip: "Export game for a website (ZIP)", share: "Copy link to this project", reset: "Discard all changes …", delete: "Delete project …",
    undo: "Undo", redo: "Redo", find: "Find", newFile: "New file …", newPicture: "New picture …", newSound: "New sound …", newMap: "New map …", insertPicture: "Insert picture into the code …", insertSound: "Insert sound into the code …", upload: "Upload files …", renameSymbol: "Rename class, method, variable …", renameFile: "Rename file …", removeFile: "Delete file …",
    start: "Run", test: "Run tests", pause: "Pause", resume: "Continue", over: "Step over", into: "Step into", out: "Step out", stop: "Stop",
    code: "Code", both: "Code and stage", visual: "Stage only", stage: "Stage", designer: "Design the stage", classes: "Class diagram", objects: "Objects", reference: "Reference", dark: "Dark theme", other: "Deutsch", stageFull: "Stage in full screen", larger: "Larger code", smaller: "Smaller code", full: "Full screen",
    docs: "Documentation", keys: "Keyboard shortcuts", themeName: "Theme",
    keysText: "F5 or Ctrl+Enter: run\nCtrl+Space: complete\nF9: breakpoint\nCtrl+Z, Ctrl+Y: undo, redo\nCtrl+F: find\nEscape, then Tab: leave the editor",
    cancel: "Cancel", create: "Create", name: "Name", ok: "OK", newTitle: "New project", untitled: "My project", copyOf: n => `${n} (copy)`, deleteQuestion: n => `Delete "${n}"? This cannot be undone.`,
    shared: "The link is in the clipboard. Whoever opens it gets a copy of the text files.", tooLong: "This project is too large for a link. Export it as ZIP instead.", sharedName: "Shared project", badLink: "This link is damaged.",
    exporting: "The game is being packed …", exportedHtml: "The game is in your downloads. A double click on the file starts it, on any computer.", exportedZip: "The ZIP is in your downloads. Upload it to itch.io or unpack it on a website.", exportErrors: "The program has errors. Correct them first.", exportFailed: "The export did not work.",
    openFolder: "Open folder …", linkFolder: "Save in a folder …", relink: "Reconnect to the folder …", unlink: "Disconnect from the folder", backUp: "Back up all projects", saveVersion: "Save version …", versions: "Versions …",
    folderCard: "Works directly with the files on this computer", inFolder: n => `Folder "${n}"`, linked: n => `The project is also in the folder "${n}". Changes on both sides are carried over.`, reconnect: n => `Reconnect "${n}"`, reconnectText: "The browser asks again for access to the folder.", unlinkText: n => `The files stay in "${n}", but changes are not carried over any more.`,
    folderLost: "The folder cannot be used. The project is still in this browser.", fromFolder: p => `Changed in the folder: ${p.slice(0, 3).join(", ")}${p.length > 3 ? " …" : ""}`, noJavaFolder: "There are no Java files in this folder.",
    onlyHere: n => n === 1 ? "One project is only in this browser. If its data is cleared, the project is gone." : `${n} projects are only in this browser. If its data is cleared, they are gone.`, backedUp: n => `${n === 1 ? "One project is" : `${n} projects are`} in the ZIP in your downloads. "Open project" brings everything back.`, restored: n => `${n === 1 ? "One project was" : `${n} projects were`} added.`,
    versionText: "You can go back to this version later. What is it called?", saveIt: "Save", unnamed: "Version", versionSaved: "The version is saved.", versionsText: "Going back keeps the current state as a version, too.", noVersions: "There are no versions yet. Jaja keeps one every ten minutes while you work, or choose \"Save version\".", automatic: "Automatic", goBack: "Go back", same: "as it is now", different: p => `different: ${p.slice(0, 3).join(", ")}${p.length > 3 ? ` and ${p.length - 3} more` : ""}`, deleteVersion: "Delete version", wentBack: "The project is as it was. The state before is among the versions.",
    blocked: "Please close Jaja in the other tabs, it was updated.",
    importing: "The Scratch project is being translated to Java …", noScratch: "This is not a project of Scratch 3.", imported: (n, t) => `${n === 1 ? "One script is" : `${n} scripts are`} Java now.${t ? ` ${t === 1 ? "One place needs" : `${t} places need`} your help: look for "TODO Scratch".` : ""}`,
    noArchive: "This is not a ZIP archive with Java files.", saved: "Your projects are saved in this browser by themselves.", notHere: "This project is on the server, and there is no connection.", notDeleted: "This needs a connection to the server.", noStore: "This browser does not keep projects. Export yours before you close the page.",
  },
  de: {
    subtitle: "Java in deinem Browser: Spiele, Diagramme und Tests. Nichts zu installieren.", newCard: "Mit einem Beispiel oder leer beginnen", openCard: "ZIP aus Jaja, BlueJ, VS Code oder von einem Ordner, oder .sb3 aus Scratch",
    yours: "Deine Projekte", examples: "Beispiele", changed: time => `Zuletzt geändert: ${time}`,
    file: "Datei", editMenu: "Bearbeiten", run: "Ausführen", view: "Ansicht", help: "Hilfe",
    new: "Neues Projekt …", open: "Projekt öffnen (ZIP, Scratch) …", all: "Alle Projekte", rename: "Projekt umbenennen …", copy: "Projekt duplizieren", export: "Projekt als ZIP exportieren", gameHtml: "Spiel als HTML-Datei exportieren", gameZip: "Spiel für eine Website exportieren (ZIP)", share: "Link zu diesem Projekt kopieren", reset: "Alle Änderungen verwerfen …", delete: "Projekt löschen …",
    undo: "Rückgängig", redo: "Wiederholen", find: "Suchen", newFile: "Neue Datei …", newPicture: "Neues Bild …", newSound: "Neuer Klang …", newMap: "Neue Karte …", insertPicture: "Bild in den Code einfügen …", insertSound: "Klang in den Code einfügen …", upload: "Dateien hochladen …", renameSymbol: "Klasse, Methode, Variable umbenennen …", renameFile: "Datei umbenennen …", removeFile: "Datei löschen …",
    start: "Starten", test: "Tests starten", pause: "Pause", resume: "Weiter", over: "Schritt darüber", into: "Schritt hinein", out: "Schritt heraus", stop: "Stopp",
    code: "Code", both: "Code und Bühne", visual: "Nur Bühne", stage: "Bühne", designer: "Bühne gestalten", classes: "Klassendiagramm", objects: "Objekte", reference: "Referenz", dark: "Dunkles Design", other: "English", stageFull: "Bühne im Vollbild", larger: "Code größer", smaller: "Code kleiner", full: "Vollbild",
    docs: "Dokumentation", keys: "Tastenkürzel", themeName: "Design",
    keysText: "F5 oder Strg+Enter: starten\nStrg+Leertaste: ergänzen\nF9: Haltepunkt\nStrg+Z, Strg+Y: rückgängig, wiederholen\nStrg+F: suchen\nEscape, dann Tab: den Editor verlassen",
    cancel: "Abbrechen", create: "Anlegen", name: "Name", ok: "OK", newTitle: "Neues Projekt", untitled: "Mein Projekt", copyOf: n => `${n} (Kopie)`, deleteQuestion: n => `„${n}“ löschen? Das lässt sich nicht rückgängig machen.`,
    shared: "Der Link ist in der Zwischenablage. Wer ihn öffnet, bekommt eine Kopie der Textdateien.", tooLong: "Dieses Projekt ist zu groß für einen Link. Exportiere es stattdessen als ZIP.", sharedName: "Geteiltes Projekt", badLink: "Dieser Link ist beschädigt.",
    exporting: "Das Spiel wird gepackt …", exportedHtml: "Das Spiel liegt in deinen Downloads. Ein Doppelklick auf die Datei startet es, auf jedem Computer.", exportedZip: "Das ZIP liegt in deinen Downloads. Lade es bei itch.io hoch oder entpacke es auf einer Website.", exportErrors: "Das Programm hat Fehler. Verbessere sie zuerst.", exportFailed: "Der Export hat nicht geklappt.",
    openFolder: "Ordner öffnen …", linkFolder: "In einem Ordner speichern …", relink: "Wieder mit dem Ordner verbinden …", unlink: "Vom Ordner trennen", backUp: "Alle Projekte sichern", saveVersion: "Version speichern …", versions: "Versionen …",
    folderCard: "Arbeitet direkt mit den Dateien auf diesem Computer", inFolder: n => `Ordner „${n}“`, linked: n => `Das Projekt liegt auch im Ordner „${n}“. Änderungen auf beiden Seiten werden übernommen.`, reconnect: n => `„${n}“ wieder verbinden`, reconnectText: "Der Browser fragt erneut nach dem Zugriff auf den Ordner.", unlinkText: n => `Die Dateien bleiben in „${n}“, aber Änderungen werden nicht mehr übernommen.`,
    folderLost: "Der Ordner lässt sich nicht benutzen. Das Projekt ist weiterhin in diesem Browser.", fromFolder: p => `Im Ordner geändert: ${p.slice(0, 3).join(", ")}${p.length > 3 ? " …" : ""}`, noJavaFolder: "In diesem Ordner sind keine Java-Dateien.",
    onlyHere: n => n === 1 ? "Ein Projekt gibt es nur in diesem Browser. Werden dessen Daten gelöscht, ist es weg." : `${n} Projekte gibt es nur in diesem Browser. Werden dessen Daten gelöscht, sind sie weg.`, backedUp: n => `${n === 1 ? "Ein Projekt liegt" : `${n} Projekte liegen`} als ZIP in deinen Downloads. „Projekt öffnen“ holt alles zurück.`, restored: n => `${n === 1 ? "Ein Projekt wurde" : `${n} Projekte wurden`} hinzugefügt.`,
    versionText: "Zu dieser Version kannst du später zurückkehren. Wie heißt sie?", saveIt: "Speichern", unnamed: "Version", versionSaved: "Die Version ist gespeichert.", versionsText: "Beim Zurückgehen bleibt auch der jetzige Stand als Version erhalten.", noVersions: "Es gibt noch keine Versionen. Jaja behält alle zehn Minuten eine, während du arbeitest, oder wähle „Version speichern“.", automatic: "Automatisch", goBack: "Zurückgehen", same: "wie jetzt", different: p => `anders: ${p.slice(0, 3).join(", ")}${p.length > 3 ? ` und ${p.length - 3} weitere` : ""}`, deleteVersion: "Version löschen", wentBack: "Das Projekt ist wieder wie damals. Der Stand davor ist bei den Versionen.",
    blocked: "Bitte schließe Jaja in den anderen Tabs, es wurde aktualisiert.",
    importing: "Das Scratch-Projekt wird in Java übersetzt …", noScratch: "Das ist kein Projekt von Scratch 3.", imported: (n, t) => `${n === 1 ? "Ein Skript ist" : `${n} Skripte sind`} jetzt Java.${t ? ` ${t === 1 ? "Eine Stelle braucht" : `${t} Stellen brauchen`} deine Hilfe: Suche nach "TODO Scratch".` : ""}`,
    noArchive: "Das ist kein ZIP-Archiv mit Java-Dateien.", saved: "Deine Projekte werden in diesem Browser von selbst gespeichert.", notHere: "Dieses Projekt liegt auf dem Server, und es gibt keine Verbindung.", notDeleted: "Dafür ist eine Verbindung zum Server nötig.", noStore: "Dieser Browser bewahrt keine Projekte auf. Exportiere dein Projekt, bevor du die Seite schließt.",
  },
};
let language = settings.get("language", /^de\b/i.test(navigator.language) ? "de" : "en"), theme = settings.get("theme", matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"), size = Number(settings.get("size", matchMedia("(pointer: coarse)").matches ? 16 : 14)), T = words[language];

// ---- projects, see store.js
let projects = [], current = null, ide = null, folder = null, hiding = 0;
const DOCS = document.querySelector('meta[name="jaja-server"]') ? "https://openpatch.github.io/jaja/" : "../";
/** On a server for schools (packages/server), projects belong to accounts; school.js does what that brings with it. */
const server = document.querySelector('meta[name="jaja-server"]')?.content, school = server ? new (await import("./school.js")).School(server, {
  make, dialog, toast, settings, templates, look, openProject, showStart, projectParts, topButtons,
  get language() { return language; }, get ide() { return ide; }, get current() { return current; }, get projects() { return projects; },
}) : null;
const store = school ? await school.enter() : await browserStore(() => toast(T.blocked));
projects = await store.projects();
/** `isLoose`: opened for a look only, such as what a student has handed in. */
const keep = async project => { if (!project.isLoose) await store.put(project); };
/** After this time, the state before the next change becomes a version by itself. */
const VERSION_EVERY = 10 * 60 * 1000;

const freeName = name => {
  let free = name;
  for (let i = 2; projects.some(p => p.name === free); i++) free = `${name} ${i}`;
  return free;
};

async function addProject(name, { files, assets = {}, changes = null, time = Date.now(), folder = null }, open = true) {
  const project = { id: crypto.randomUUID(), name: freeName(name), files, assets, changes, time, versioned: Date.now(), folder };
  projects.push(project);
  navigator.storage?.persist?.().catch(() => { }); // asks the browser not to clear them away
  await store.put(project);
  if (open) openProject(project);
}

let opening = 0;
async function openProject(project) {
  const mine = ++opening;
  if (project.stub) {
    try { await store.load(project); } catch (e) {
      console.warn(e);
      return toast(T.notHere);
    }
    if (mine !== opening) return;
  }
  closeProject();
  current = project;
  if (!project.isLoose) settings.set("project", project.id);
  ide = document.createElement("jaja-ide");
  ide.setAttribute("layout", "page");
  ide.setAttribute("name", project.name);
  ide.storage = {
    load: () => project.changes,
    save(changes) {
      if (!projects.includes(project)) return; // deleted, or only to look at
      const before = project.changes ?? null, now = Date.now();
      if (!(now - project.versioned < VERSION_EVERY)) {
        project.versioned = now;
        store.addVersion(project.id, before).catch(e => console.warn("Jaja: no version was kept", e));
      }
      project.changes = changes;
      project.time = now;
      syncSoon();
      return store.put(project);
    },
  };
  $("start").hidden = true;
  $("work").hidden = false;
  look();
  // the examples' pictures lie next to this file
  const assets = Object.fromEntries(Object.entries(project.assets).map(([path, from]) => [path, typeof from === "string" ? new URL(from, import.meta.url).href : from]));
  ide.open({ files: project.files, assets, hidden: project.hidden, readonly: project.readonly });
  $("work").append(ide, school?.panel(project) ?? "");
  school?.drawState();
  folder = project.folder ? new Folder(project.folder.handle, project.folder.known) : null;
  if (folder) connectFolder(false);
}

function closeProject() {
  ide?.remove(); // saves
  $("work").replaceChildren();
  clearTimeout(syncing);
  ide = current = folder = null;
  isConnected = false;
}

function showStart() {
  closeProject();
  settings.set("project", "");
  $("work").hidden = true;
  $("start").hidden = false;
  look();
}

/** Turns an .sb3 of Scratch 3 into a Java project. */
async function openScratch(file) {
  toast(T.importing);
  const name = file.name.replace(/\.sb3$/i, "").slice(0, 60) || "Scratch";
  try {
    const { importScratch } = await import("./sb3.js"), reference = await (await fetch(new URL("./standalone/scratch/api.json", import.meta.url))).json();
    const found = await importScratch(new Uint8Array(await file.arrayBuffer()), { name, language, methods: [...new Set(reference.filter(r => r.class === "Sprite" || r.class === "Stage").map(r => r.name))] });
    if (!found) return toast(T.noScratch);
    await addProject(name, found);
    toast(T.imported(found.scripts, found.todos));
  } catch (e) {
    console.error(e);
    toast(T.noScratch);
  }
}
async function openArchive(file) {
  if (/\.sb3$/i.test(file.name)) return openScratch(file);
  const all = await unzip(new Uint8Array(await file.arrayBuffer())).catch(() => []), about = all.find(([path]) => path === BACKUP);
  if (about) return openBackup(all, JSON.parse(toText(about[1])));
  const found = await readProject(file);
  if (!found) return toast(T.noArchive);
  await addProject(file.name.replace(/\.zip$/i, "") || T.untitled, found);
}

const addExample = t => addProject(t.name[language], t);

async function newProject() {
  const answer = await dialog({ title: T.newTitle, name: freeName(T.untitled), kinds: true, ok: T.create });
  if (answer) await addProject(answer.name || T.untitled, templates.find(t => t.id === answer.kind));
}

// ---- versions
const keepVersion = async name => {
  const project = current;
  if (project.isLoose) return;
  await ide.save();
  await store.addVersion(project.id, project.changes ?? null, name);
  project.versioned = Date.now();
};
async function saveVersion() {
  const answer = await dialog({ title: T.saveVersion.replace(" …", ""), text: T.versionText, name: "", ok: T.saveIt });
  if (!answer) return;
  await keepVersion(answer.name || T.unnamed);
  toast(T.versionSaved);
}
/** What tells whether a file is the same in two versions. */
const stateOf = (project, changes) => {
  const { files, assets } = withChanges(project, changes), state = new Map(Object.entries(files));
  for (const p in assets) state.set(p, changes?.assets?.[p]?.data ?? String(project.assets[p] instanceof Uint8Array ? "original" : assets[p]));
  return state;
};
async function showVersions() {
  await ide.save();
  const project = current, now = stateOf(project, project.changes), list = await store.versions(project.id), time = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" });
  const box = make("div", { className: "versions" }, ...list.map(v => {
    const then = stateOf(project, v.changes), different = [...new Set([...now.keys(), ...then.keys()])].filter(p => now.get(p) !== then.get(p));
    const row = make("div", {}, make("div", {}, make("b", { textContent: v.name ?? T.automatic }), make("small", { textContent: `${time.format(v.time)} · ${different.length ? T.different(different) : T.same}` })),
      make("button", { type: "button", textContent: T.goBack, disabled: !different.length, onclick: async () => {
        document.querySelector("dialog").close("");
        await keepVersion(null);
        project.changes = v.changes;
        await store.put(project);
        // the element would save its own state when it leaves the page
        ide.storage = null;
        openProject(project);
        syncSoon();
        toast(T.wentBack);
      } }),
      make("button", { type: "button", textContent: "×", title: T.deleteVersion, ariaLabel: T.deleteVersion, onclick: async () => {
        await store.deleteVersion(v.id);
        row.remove();
      } }));
    return row;
  }));
  await dialog({ title: T.versions.replace(" …", ""), text: list.length ? T.versionsText : T.noVersions, content: box, only: true });
}

// ---- a folder of this computer
let syncing = 0, isConnected = false;
function syncSoon() {
  if (!folder || !isConnected) return;
  clearTimeout(syncing);
  syncing = setTimeout(syncFolder, 1200);
}
async function syncFolder() {
  const project = current, mine = folder, element = ide;
  if (!mine || !isConnected) return;
  try {
    const incoming = await mine.sync(await element.readFiles());
    if (current !== project) return;
    if (incoming.length) {
      await keepVersion(null);
      for (const [path, bytes] of incoming) element.setFile(path, isText(path) ? toText(bytes) : bytes);
      toast(T.fromFolder(incoming.map(f => f[0])));
    }
    project.folder = { handle: mine.handle, known: mine.known };
    await store.put(project);
  } catch (e) {
    console.warn("Jaja: the folder", e);
    if (current !== project) return;
    isConnected = false;
    drawFolder();
    toast(T.folderLost);
  }
}
async function connectFolder(ask) {
  const mine = folder, open = await mine.isOpen(ask).catch(() => false);
  if (folder !== mine) return;
  isConnected = open;
  drawFolder();
  if (open) await syncFolder();
}
async function linkFolder() {
  if (folder) {
    if (!isConnected) return connectFolder(true);
    if (!await dialog({ title: T.unlink, text: T.unlinkText(folder.name) })) return;
    folder = null;
    isConnected = false;
    current.folder = null;
    await keep(current);
    return drawFolder();
  }
  try { folder = await newFolder(current.name); } catch (e) { return void (e.name === "AbortError" || toast(T.folderLost)); }
  await connectFolder(true);
  if (isConnected) toast(T.linked(folder.name));
}
async function openFolder() {
  let chosen;
  try {
    chosen = await chooseFolder();
    const found = await chosen.read(), project = toProject(found);
    if (!project) return toast(T.noJavaFolder);
    // the same paths as on the disk: nothing is taken off
    const plain = { files: Object.fromEntries(found.filter(f => isText(f[0])).map(([p, b]) => [p, toText(b)])), assets: Object.fromEntries(found.filter(f => !isText(f[0]))) };
    await addProject(chosen.name, { ...plain, folder: { handle: chosen.handle, known: chosen.known } });
  } catch (e) {
    if (e.name === "AbortError") return;
    console.warn(e);
    toast(T.folderLost);
  }
}
function drawFolder() {
  const button = document.querySelector(".menus .folder");
  if (!button) return;
  button.hidden = !folder;
  if (!folder) return;
  button.textContent = isConnected ? folder.name : T.reconnect(folder.name);
  button.classList.toggle("lost", !isConnected);
  button.title = isConnected ? T.linked(folder.name) : T.reconnectText;
}
addEventListener("focus", () => syncSoon());

// ---- a copy of everything
const BACKUP = "jaja-backup.json";
async function backUp() {
  await ide?.save();
  const files = [], about = [], folders = new Set();
  for (const p of projects) {
    if (p.stub) try { await store.load(p); } catch { return toast(T.notHere); }
    let name = p.name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "project";
    for (let i = 2; folders.has(name); i++) name = name.replace(/ \(\d+\)$/, "") + ` (${i})`;
    folders.add(name);
    about.push({ name: p.name, folder: name, time: p.time });
    const { files: texts, assets, written } = withChanges(p, p.changes);
    for (const [path, text] of Object.entries(texts)) files.push([`${name}/${path}`, new TextEncoder().encode(text)]);
    for (const [path, from] of [...Object.entries(assets), ...written]) {
      if (typeof from !== "string") files.push([`${name}/${path}`, new Uint8Array(from.buffer, from.byteOffset, from.byteLength)]);
      else {
        const answer = await fetch(new URL(from, import.meta.url)).catch(() => null);
        if (answer?.ok) files.push([`${name}/${path}`, new Uint8Array(await answer.arrayBuffer())]);
      }
    }
  }
  files.unshift([BACKUP, new TextEncoder().encode(JSON.stringify({ version: 1, projects: about }))]);
  saveAs(zip(files), `Jaja ${new Date().toISOString().slice(0, 10)}.zip`);
  for (const p of projects) {
    p.saved = Math.max(Date.now(), p.time);
    await store.put(p);
  }
  if (!ide) drawStart();
  toast(T.backedUp(about.length));
}
async function openBackup(all, { projects: list }) {
  for (const { name, folder, time } of list) {
    const files = all.filter(([path]) => path.startsWith(folder + "/")).map(([path, bytes]) => [path.slice(folder.length + 1), bytes]);
    await addProject(String(name), { files: Object.fromEntries(files.filter(f => isText(f[0])).map(([p, b]) => [p, toText(b)])), assets: Object.fromEntries(files.filter(f => !isText(f[0]))), time }, false);
  }
  showStart();
  toast(T.restored(list.length));
}
/** Projects that would be lost with this browser's data. */
const endangered = () => projects.filter(p => !p.folder && p.changes && !(p.saved >= p.time));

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

/** A game that others can play without this page. */
const game = kind => async () => {
  toast(T.exporting);
  const { ok, errors } = await ide.exportGame(kind);
  toast(ok ? kind === "zip" ? T.exportedZip : T.exportedHtml : errors?.length ? T.exportErrors : T.exportFailed);
};

// ---- menus
/** [name, action, keys, isChecked]; null is a line. */
/** Asks first if something would be lost. */
const leaving = job => async () => { if (!school || await school.mayLeave()) await job(); };
const menus = () => {
  const { running, paused, busy } = ide.state, step = kind => () => ide.resume(kind), has = [["start", !busy], ["pause", running && !paused], ["resume", paused], ["over", paused], ["into", paused], ["out", paused], ["stop", running || busy]];
  const command = name => () => ide.command(name), enabled = Object.fromEntries(has);
  return {
    file: [["new", leaving(newProject)], ["open", leaving(() => $("zip").click())], ["all", leaving(showStart)], null, ["rename", rename, "", null, !current.isLoose && !current.task], ["copy", leaving(copy)], ["export", async () => {
      const project = current;
      await ide.command("export");
      await ide.save();
      project.saved = Math.max(Date.now(), project.time); // the clock may have been changed
      await keep(project);
    }], ...canUseFolders() && !current.isLoose && !current.task ? [["openFolder", leaving(openFolder)], [folder ? isConnected ? "unlink" : "relink" : "linkFolder", linkFolder]] : [], ["backUp", backUp], null, ["saveVersion", saveVersion, "", null, !current.isLoose], ["versions", showVersions, "", null, !current.isLoose], null, ["gameHtml", game("html")], ["gameZip", game("zip")], ["share", share], null, ["reset", command("reset")], ["delete", remove, "", null, !current.isLoose]],
    editMenu: [["undo", command("undo"), "Ctrl+Z"], ["redo", command("redo"), "Ctrl+Y"], ["find", command("find"), "Ctrl+F"], null, ["newFile", command("new")], ["newPicture", command("new-picture")], ["newSound", command("new-sound")], ["newMap", command("new-map")], ["insertPicture", command("insert-picture")], ["insertSound", command("insert-sound")], ["upload", command("upload")], ["renameSymbol", command("rename-symbol"), "F2"], ["renameFile", command("rename")], ["removeFile", command("remove")]],
    run: [["start", () => ide.run(), "F5"], ["test", () => ide.test()], ["pause", () => ide.pause()], ["resume", step(null)], ["over", step("over")], ["into", step("into")], ["out", step("out")], ["stop", () => ide.stop()]].map(m => [...m, ...m.length < 3 ? [""] : [], null, enabled[m[0]] ?? true]),
    view: [...["code", "both", "visual"].map(a => [a, () => { ide.arrangement = a; }, "", ide.arrangement === a]), null, ...["stage", "designer", "classes", "objects", "reference"].map(v => [v, () => { ide.view = v; }, "", ide.view === v]), null,
      ["larger", () => resize(1)], ["smaller", () => resize(-1)], ["dark", switchTheme, "", theme === "dark"], ["other", switchLanguage], ["stageFull", () => ide.command("stage-full"), "Alt+Enter"], ["full", () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()]],
    help: [["docs", () => open(DOCS, "_blank", "noopener")], ["keys", () => dialog({ title: T.keys, text: T.keysText, only: true })]],
  };
};

function drawMenus() {
  const bar = document.createElement("div"), logo = Object.assign(document.createElement("img"), { src: new URL("logo-small.svg", import.meta.url).href, alt: "" });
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
  bar.append(logo, ...["file", "editMenu", "run", "view", "help"].map(id => {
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
  }), make("button", { className: "folder", type: "button", hidden: true, onclick: () => isConnected ? syncFolder() : linkFolder() }), school ? make("span", { className: "server", role: "status" }) : "");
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
  await keep(current);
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
  try { await store.delete(id); } catch (e) {
    console.warn(e);
    return toast(T.notDeleted);
  }
  projects.splice(projects.indexOf(current), 1);
  showStart();
}

// ---- the start page
function topButtons() { return [make("button", { textContent: T.themeName, onclick: switchTheme }), make("button", { textContent: T.other, onclick: switchLanguage }), make("button", { textContent: T.docs, onclick: () => { location.href = DOCS; } })]; }
/** Making and opening projects, those that `fits` lets through, and the examples. */
function projectParts(fits) {
  const card = (title, about, action, className = "") => make("button", { className, onclick: action }, make("b", { textContent: title }), make("small", { textContent: about }));
  const time = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" }), shown = projects.filter(fits);
  const start = make("div", { className: "cards" }, card(T.new.replace(" …", ""), T.newCard, newProject, "main"), card(T.open.replace(" …", ""), T.openCard, () => $("zip").click()), ...canUseFolders() ? [card(T.openFolder.replace(" …", ""), T.folderCard, openFolder)] : []);
  const yours = shown.length ? make("div", { className: "cards" }, ...[...shown].sort((a, b) => b.time - a.time).map(p => card(p.name, (p.folder ? `${T.inFolder(p.folder.handle.name)} · ` : "") + T.changed(time.format(p.time)), () => openProject(p)))) : null;
  return [
    ...school ? [make("h2", { textContent: T.yours })] : [], start,
    ...!school && endangered().length ? [make("p", { className: "notice" }, T.onlyHere(endangered().length) + " ", make("button", { textContent: T.backUp, onclick: backUp }))] : [],
    ...yours ? [make("h2", { textContent: school ? "" : T.yours }), yours] : [],
    make("h2", { textContent: T.examples }), make("div", { className: "cards" }, ...templates.filter(t => t.id !== "empty").map(t => card(t.name[language], t.about[language], () => addExample(t)))),
  ];
}
function drawStart() {
  if (school) return school.draw();
  $("start").replaceChildren(
    make("div", { className: "top" }, ...topButtons()),
    make("header", {}, make("img", { src: new URL("logo.svg", import.meta.url).href, alt: "" }), make("h1", { textContent: "Jaja" }), make("p", { textContent: T.subtitle })),
    ...projectParts(() => true),
  );
}

function toast(text) {
  $("toast").textContent = text;
  $("toast").classList.add("shown");
  clearTimeout(hiding);
  hiding = setTimeout(() => $("toast").classList.remove("shown"), 5000);
}

function dialog({ title, text = "", name = null, kinds = false, ok = T.ok, only = false, content = null }) {
  const box = document.querySelector("dialog");
  box.querySelector("h1").textContent = title;
  box.querySelector("p").textContent = text;
  $("content").replaceChildren(...content ? [content] : []);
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
    box.onclose = () => {
      $("content").replaceChildren();
      resolve(box.returnValue === "ok" ? { name: $("name").value.trim(), kind: box.querySelector(":checked")?.value } : null);
    };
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
  drawFolder();
  school?.drawState();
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
    if (school) ide?.save().then(() => store.flush());
    else toast(store.isLasting ? T.saved : T.noStore);
  }
}, true);
addEventListener("hashchange", openLink);

if (!await openLink()) {
  const last = projects.find(p => p.id === settings.get("project"));
  if (last) openProject(last);
  else showStart();
}
if (!store.isLasting) toast(T.noStore);
document.documentElement.dataset.ready = "";

// without a connection: see scripts/offline.mjs. Not on localhost, where files change all the time.
if ("serviceWorker" in navigator && (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname) || /[?&]offline\b/.test(location.search))) {
  // the page comes first, then the rest is loaded for later
  setTimeout(() => navigator.serviceWorker.register(new URL("./sw.js", import.meta.url)).catch(e => console.warn("Jaja: not available offline", e)), 4000);
}

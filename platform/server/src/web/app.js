// The full-page app: a start page, menus, and several projects in this browser's IndexedDB. The IDE itself is <codebude-ide layout="page">.
import { isText, saveAs, toText, unzip, withChanges, zip } from "./standalone/codebude-files.js";
import { ideLib, loadIde } from "./lib/ide-lib.js";
import { Folder, canUseFolders, chooseFolder, newFolder } from "./lib/folder.js";
import { browserStore } from "./lib/store.js";
import { templates } from "./templates.js";
import { createElement } from "react";
import { showShell, clearShell } from "./components/layout";
import { symbols } from "./components/icons.js";
import { Projects } from "./pages/projects";
import { navigate } from "./router";
import { TYPES, hasEntry, typeIcon, typeOfLibraries } from "./lib/types.js";
import { pythonTestFor, testFor, testable, testableInPython } from "./lib/unit-test.js";
import { addressOf, routeOf, root } from "./routes";

const $ = id => document.getElementById(id);
const make = (name, props = {}, ...children) => {
  const node = Object.assign(document.createElement(name), props);
  node.append(...children);
  return node;
};
const settings = {
  get: (name, otherwise) => { try { return localStorage["codebude-app/" + name] ?? otherwise; } catch { return otherwise; } },
  set: (name, value) => { try { localStorage["codebude-app/" + name] = value; } catch { } },
  forget: name => { try { localStorage.removeItem("codebude-app/" + name); } catch { } },
};
const words = {
  en: {
    types: { java: ["Java", "Programs, and games with Scratch for Java"], python: ["Python", "Programs, turtle, pygame, diagrams"], web: ["Website", "HTML, CSS and JavaScript"], p5: ["p5.js", "Drawings and animations with JavaScript"], sql: ["SQL", "Tables and queries"], typst: ["Typst", "Reports and worksheets as PDF"], openscad: ["OpenSCAD", "3D models from code, for the 3D printer"], pythonscad: ["PythonSCAD", "3D models with Python, for the 3D printer"], ev3: ["EV3 robot", "Blocks for LEGO MINDSTORMS EV3, with a simulated robot"], calliope: ["Calliope mini", "Blocks for the Calliope mini, with a simulator"], blockflow: ["Blocks", "Games and stories with sprites; opens projects from Scratch"], assembler: ["Assembler", "Program a mini PC: memory, registers and a screen"] },
    make: "What do you want to make?", newOf: t => `New project: ${t}`, everything: "All", searchProjects: "Search projects", nothingFound: "Nothing found.",
    subtitle: "Programs, websites, databases, documents and 3D models, in your browser. Nothing to install.", openCard: "ZIP from Codebude, BlueJ, VS Code or any folder, .sb3 from Scratch, or .hex from the Calliope mini",
    footerTagline: "Programs, websites, databases and documents in the browser", builtWith: "Built with", byOpenPatch: "by OpenPatch",
    yours: "Your projects", examples: "Examples", changed: time => `Last changed ${time}`,
    file: "File", editMenu: "Edit", run: "Run", view: "View", help: "Help",
    new: "New project …", open: "Open project (ZIP, Scratch) …", all: "All projects", rename: "Rename project …", copy: "Duplicate project", export: "Export project as ZIP", gameHtml: "Export game as HTML file", gameZip: "Export game for a website (ZIP)", share: "Copy link to this project", reset: "Discard all changes …", delete: "Delete project …",
    gallery: "Show in the gallery …", undo: "Undo", redo: "Redo", find: "Find", newFile: "New file …", newPicture: "New picture …", newDrawing: "New drawing (SVG) …", newSound: "New sound …", newMap: "New map …", newTutorial: "Tutorial", newTest: "New unit test …", newTestText: "Codebude writes the beginning: one test for each method. You add what should come out.", testOf: "Class to test", testKinds: { java: "Java", sprite: "sprite", stage: "stage" }, noTestable: "There is no class with methods to test yet.", noFunctions: "There is no function to test yet.", functionsOf: "Functions of", testExists: p => `${p} is there already.`, libraries: "Libraries …", librariesText: "What programs in this project can use. What is off is not offered and cannot be imported.", libraryNames: { scratch: ["Scratch for Java", "org.openpatch.scratch: stage, sprites, games"], nrw: ["Classes for the NRW Abitur", "nrw: List, Stack, Queue, trees, Graph, Client, Connection, Server, SQLite"], junit: ["JUnit 5", "org.junit.jupiter.api: unit tests"], zeichnen: ["Zeichnen mit Java", "zeichnen, turtle, farbmanagment: figures and drawing"], ui: ["User interfaces", "ui: windows, buttons, text fields and lists"] }, insertPicture: "Insert picture into the code …", insertSound: "Insert sound into the code …", assetLibrary: "From the asset library …", upload: "Upload files …", renameSymbol: "Rename class, method, variable …", renameName: "Rename a name everywhere …", renameFile: "Rename file …", removeFile: "Delete file …",
    debugMode: "Debug mode of the stage", start: "Run", test: "Run tests", pause: "Pause", resume: "Continue", over: "Step over", into: "Step into", out: "Step out", stop: "Stop",
    code: "Code", both: "Code and visual", visual: "Visual only", stage: "Stage", classes: "Class diagram", objects: "Objects", reference: "Reference", dark: "Dark theme", other: "Deutsch", showFiles: "Files", stageFull: "Stage in full screen", larger: "Larger code", smaller: "Smaller code", full: "Full screen",
    docs: "Documentation", keys: "Keyboard shortcuts", toLight: "Light theme", toDark: "Dark theme", languageName: "Language", settingsName: "Settings", menuName: "Menu", noProjects: "Nothing here yet. Make a new project, or start with one of the examples.",
    keysText: "F5 or Ctrl+Enter: run\nCtrl+Space: complete\nF9: breakpoint\nCtrl+Z, Ctrl+Y: undo, redo\nCtrl+F: find\nEscape, then Tab: leave the editor",
    cancel: "Cancel", create: "Create", name: "Name", ok: "OK", newTitle: "New project", untitled: "My project", copyOf: n => `${n} (copy)`, deleteQuestion: n => `Delete "${n}"? This cannot be undone.`,
    shared: "The link is in the clipboard. Whoever opens it gets a copy of the text files.", tooLong: "This project is too large for a link. Export it as ZIP instead.", sharedName: "Shared project", badLink: "This link is damaged.",
    exporting: "The game is being packed …", exportedHtml: "The game is in your downloads. A double click on the file starts it, on any computer.", exportedZip: "The ZIP is in your downloads. Upload it to itch.io or unpack it on a website.", exportErrors: "The program has errors. Correct them first.", exportFailed: "The export did not work.",
    openFolder: "Open folder …", linkFolder: "Save in a folder …", relink: "Reconnect to the folder …", unlink: "Disconnect from the folder", backUp: "Back up all projects", saveVersion: "Save version …", versions: "Versions …",
    folderCard: "Works directly with the files on this computer", inFolder: n => `Folder "${n}"`, linked: n => `The project is also in the folder "${n}". Changes on both sides are carried over.`, reconnect: n => `Reconnect "${n}"`, reconnectText: "The browser asks again for access to the folder.", unlinkText: n => `The files stay in "${n}", but changes are not carried over any more.`,
    folderLost: "The folder cannot be used. The project is still in this browser.", fromFolder: p => `Changed in the folder: ${p.slice(0, 3).join(", ")}${p.length > 3 ? " …" : ""}`, noJavaFolder: "There is no program, website or document in this folder.",
    onlyHere: n => n === 1 ? "One project is only in this browser. If its data is cleared, the project is gone." : `${n} projects are only in this browser. If its data is cleared, they are gone.`, backedUp: n => `${n === 1 ? "One project is" : `${n} projects are`} in the ZIP in your downloads. "Open project" brings everything back.`, restored: n => `${n === 1 ? "One project was" : `${n} projects were`} added.`,
    versionText: "You can go back to this version later. What is it called?", saveIt: "Save", unnamed: "Version", versionSaved: "The version is saved.", versionsText: "Going back keeps the current state as a version, too.", noVersions: "There are no versions yet. Codebude keeps one every ten minutes while you work, or choose \"Save version\".", automatic: "Automatic", goBack: "Go back", same: "as it is now", different: p => `different: ${p.slice(0, 3).join(", ")}${p.length > 3 ? ` and ${p.length - 3} more` : ""}`, deleteVersion: "Delete version", wentBack: "The project is as it was. The state before is among the versions.",
    blocked: "Please close Codebude in the other tabs, it was updated.",
    importing: "The Scratch project is being translated to Java …", noScratch: "This is not a project of Scratch 3.", scratchTitle: "Open a project from Scratch", scratchAs: { blocks: ["Blocks", "Goes on as it is, with sprites as files"], java: ["Java", "Every sprite becomes a class: for the step from blocks to text"] }, scratchMissing: n => `Missing in the file: ${n} costumes or sounds.`,
    imported: (n, t) => `${n === 1 ? "One script is" : `${n} scripts are`} Java now.${t ? ` ${t === 1 ? "One place needs" : `${t} places need`} your help: look for "TODO Scratch".` : ""}`,
    noArchive: "There is no project in this file.", noHex: "This file holds no blocks for the Calliope mini.", hexExtensions: names => `This program needs extensions that Codebude does not have: ${names}`, saved: "Your projects are saved in this browser by themselves.", noProject: "This project is not in this browser, or it was deleted.", notHere: "This project is on the server, and there is no connection.", notDeleted: "This needs a connection to the server.", noStore: "This browser does not keep projects. Export yours before you close the page.",
  },
  de: {
    types: { java: ["Java", "Programme und Spiele mit Scratch for Java"], python: ["Python", "Programme, Turtle, pygame, Diagramme"], web: ["Website", "HTML, CSS und JavaScript"], p5: ["p5.js", "Zeichnungen und Animationen mit JavaScript"], sql: ["SQL", "Tabellen und Abfragen"], typst: ["Typst", "Berichte und Arbeitsblätter als PDF"], openscad: ["OpenSCAD", "3D-Modelle aus Code, für den 3D-Drucker"], pythonscad: ["PythonSCAD", "3D-Modelle mit Python, für den 3D-Drucker"], ev3: ["EV3-Roboter", "Blöcke für LEGO MINDSTORMS EV3, mit simuliertem Roboter"], calliope: ["Calliope mini", "Blöcke für den Calliope mini, mit Simulator"], blockflow: ["Blöcke", "Spiele und Geschichten mit Figuren; öffnet Projekte aus Scratch"], assembler: ["Assembler", "Einen Mini-PC programmieren: Speicher, Register und Bildschirm"] },
    make: "Was möchtest du machen?", newOf: t => `Neues Projekt: ${t}`, everything: "Alle", searchProjects: "Projekte suchen", nothingFound: "Nichts gefunden.",
    subtitle: "Programme, Websites, Datenbanken, Dokumente und 3D-Modelle, in deinem Browser. Nichts zu installieren.", openCard: "ZIP aus Codebude, BlueJ, VS Code oder von einem Ordner, .sb3 aus Scratch oder .hex vom Calliope mini",
    footerTagline: "Programme, Websites, Datenbanken und Dokumente im Browser", builtWith: "Entwickelt mit", byOpenPatch: "von OpenPatch",
    yours: "Deine Projekte", examples: "Beispiele", changed: time => `Zuletzt geändert: ${time}`,
    file: "Datei", editMenu: "Bearbeiten", run: "Ausführen", view: "Ansicht", help: "Hilfe",
    new: "Neues Projekt …", open: "Projekt öffnen (ZIP, Scratch) …", all: "Alle Projekte", rename: "Projekt umbenennen …", copy: "Projekt duplizieren", export: "Projekt als ZIP exportieren", gameHtml: "Spiel als HTML-Datei exportieren", gameZip: "Spiel für eine Website exportieren (ZIP)", share: "Link zu diesem Projekt kopieren", reset: "Alle Änderungen verwerfen …", delete: "Projekt löschen …",
    gallery: "In der Galerie zeigen …", undo: "Rückgängig", redo: "Wiederholen", find: "Suchen", newFile: "Neue Datei …", newPicture: "Neues Bild …", newDrawing: "Neue Zeichnung (SVG) …", newSound: "Neuer Klang …", newMap: "Neue Karte …", newTutorial: "Anleitung", newTest: "Neuer Unit-Test …", newTestText: "Codebude schreibt den Anfang: einen Test für jede Methode. Du ergänzt, was herauskommen soll.", testOf: "Klasse, die geprüft wird", testKinds: { java: "Java", sprite: "Figur", stage: "Bühne" }, noTestable: "Es gibt noch keine Klasse mit Methoden zum Testen.", noFunctions: "Es gibt noch keine Funktion zum Testen.", functionsOf: "Funktionen aus", testExists: p => `${p} gibt es schon.`, libraries: "Bibliotheken …", librariesText: "Was Programme in diesem Projekt benutzen können. Was aus ist, wird nicht angeboten und lässt sich nicht importieren.", libraryNames: { scratch: ["Scratch for Java", "org.openpatch.scratch: Bühne, Figuren, Spiele"], nrw: ["Klassen für das NRW-Abitur", "nrw: List, Stack, Queue, Bäume, Graph, Client, Connection, Server, SQLite"], junit: ["JUnit 5", "org.junit.jupiter.api: Unit-Tests"], zeichnen: ["Zeichnen mit Java", "zeichnen, turtle, farbmanagment: Figuren und Zeichnungen"], ui: ["Benutzeroberflächen", "ui: Fenster, Schaltflächen, Textfelder und Listen"] }, insertPicture: "Bild in den Code einfügen …", insertSound: "Klang in den Code einfügen …", assetLibrary: "Aus der Asset-Bibliothek …", upload: "Dateien hochladen …", renameSymbol: "Klasse, Methode, Variable umbenennen …", renameName: "Namen überall umbenennen …", renameFile: "Datei umbenennen …", removeFile: "Datei löschen …",
    debugMode: "Debug-Modus der Bühne", start: "Starten", test: "Tests starten", pause: "Pause", resume: "Weiter", over: "Schritt darüber", into: "Schritt hinein", out: "Schritt heraus", stop: "Stopp",
    code: "Code", both: "Code und Bild", visual: "Nur Bild", stage: "Bühne", classes: "Klassendiagramm", objects: "Objekte", reference: "Referenz", dark: "Dunkles Design", other: "English", showFiles: "Dateien", stageFull: "Bühne im Vollbild", larger: "Code größer", smaller: "Code kleiner", full: "Vollbild",
    docs: "Dokumentation", keys: "Tastenkürzel", toLight: "Helles Design", toDark: "Dunkles Design", languageName: "Sprache", settingsName: "Einstellungen", menuName: "Menü", noProjects: "Hier ist noch nichts. Lege ein neues Projekt an oder beginne mit einem der Beispiele.",
    keysText: "F5 oder Strg+Enter: starten\nStrg+Leertaste: ergänzen\nF9: Haltepunkt\nStrg+Z, Strg+Y: rückgängig, wiederholen\nStrg+F: suchen\nEscape, dann Tab: den Editor verlassen",
    cancel: "Abbrechen", create: "Anlegen", name: "Name", ok: "OK", newTitle: "Neues Projekt", untitled: "Mein Projekt", copyOf: n => `${n} (Kopie)`, deleteQuestion: n => `„${n}“ löschen? Das lässt sich nicht rückgängig machen.`,
    shared: "Der Link ist in der Zwischenablage. Wer ihn öffnet, bekommt eine Kopie der Textdateien.", tooLong: "Dieses Projekt ist zu groß für einen Link. Exportiere es stattdessen als ZIP.", sharedName: "Geteiltes Projekt", badLink: "Dieser Link ist beschädigt.",
    exporting: "Das Spiel wird gepackt …", exportedHtml: "Das Spiel liegt in deinen Downloads. Ein Doppelklick auf die Datei startet es, auf jedem Computer.", exportedZip: "Das ZIP liegt in deinen Downloads. Lade es bei itch.io hoch oder entpacke es auf einer Website.", exportErrors: "Das Programm hat Fehler. Verbessere sie zuerst.", exportFailed: "Der Export hat nicht geklappt.",
    openFolder: "Ordner öffnen …", linkFolder: "In einem Ordner speichern …", relink: "Wieder mit dem Ordner verbinden …", unlink: "Vom Ordner trennen", backUp: "Alle Projekte sichern", saveVersion: "Version speichern …", versions: "Versionen …",
    folderCard: "Arbeitet direkt mit den Dateien auf diesem Computer", inFolder: n => `Ordner „${n}“`, linked: n => `Das Projekt liegt auch im Ordner „${n}“. Änderungen auf beiden Seiten werden übernommen.`, reconnect: n => `„${n}“ wieder verbinden`, reconnectText: "Der Browser fragt erneut nach dem Zugriff auf den Ordner.", unlinkText: n => `Die Dateien bleiben in „${n}“, aber Änderungen werden nicht mehr übernommen.`,
    folderLost: "Der Ordner lässt sich nicht benutzen. Das Projekt ist weiterhin in diesem Browser.", fromFolder: p => `Im Ordner geändert: ${p.slice(0, 3).join(", ")}${p.length > 3 ? " …" : ""}`, noJavaFolder: "In diesem Ordner ist kein Programm, keine Website und kein Dokument.",
    onlyHere: n => n === 1 ? "Ein Projekt gibt es nur in diesem Browser. Werden dessen Daten gelöscht, ist es weg." : `${n} Projekte gibt es nur in diesem Browser. Werden dessen Daten gelöscht, sind sie weg.`, backedUp: n => `${n === 1 ? "Ein Projekt liegt" : `${n} Projekte liegen`} als ZIP in deinen Downloads. „Projekt öffnen“ holt alles zurück.`, restored: n => `${n === 1 ? "Ein Projekt wurde" : `${n} Projekte wurden`} hinzugefügt.`,
    versionText: "Zu dieser Version kannst du später zurückkehren. Wie heißt sie?", saveIt: "Speichern", unnamed: "Version", versionSaved: "Die Version ist gespeichert.", versionsText: "Beim Zurückgehen bleibt auch der jetzige Stand als Version erhalten.", noVersions: "Es gibt noch keine Versionen. Codebude behält alle zehn Minuten eine, während du arbeitest, oder wähle „Version speichern“.", automatic: "Automatisch", goBack: "Zurückgehen", same: "wie jetzt", different: p => `anders: ${p.slice(0, 3).join(", ")}${p.length > 3 ? ` und ${p.length - 3} weitere` : ""}`, deleteVersion: "Version löschen", wentBack: "Das Projekt ist wieder wie damals. Der Stand davor ist bei den Versionen.",
    blocked: "Bitte schließe Codebude in den anderen Tabs, es wurde aktualisiert.",
    importing: "Das Scratch-Projekt wird in Java übersetzt …", noScratch: "Das ist kein Projekt von Scratch 3.", scratchTitle: "Projekt aus Scratch öffnen", scratchAs: { blocks: ["Blöcke", "Geht weiter, wie es ist, mit Figuren als Dateien"], java: ["Java", "Jede Figur wird eine Klasse: für den Schritt von Blöcken zu Text"] }, scratchMissing: n => `In der Datei fehlen Kostüme oder Klänge: ${n}`,
    imported: (n, t) => `${n === 1 ? "Ein Skript ist" : `${n} Skripte sind`} jetzt Java.${t ? ` ${t === 1 ? "Eine Stelle braucht" : `${t} Stellen brauchen`} deine Hilfe: Suche nach "TODO Scratch".` : ""}`,
    noArchive: "In dieser Datei ist kein Projekt.", noHex: "In dieser Datei sind keine Blöcke für den Calliope mini.", hexExtensions: names => `Dieses Programm braucht Erweiterungen, die Codebude nicht hat: ${names}`, saved: "Deine Projekte werden in diesem Browser von selbst gespeichert.", noProject: "Dieses Projekt gibt es in diesem Browser nicht, oder es wurde gelöscht.", notHere: "Dieses Projekt liegt auf dem Server, und es gibt keine Verbindung.", notDeleted: "Dafür ist eine Verbindung zum Server nötig.", noStore: "Dieser Browser bewahrt keine Projekte auf. Exportiere dein Projekt, bevor du die Seite schließt.",
  },
};
let language = settings.get("language", /^de\b/i.test(navigator.language) ? "de" : "en"), theme = settings.get("theme", matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"), size = Number(settings.get("size", matchMedia("(pointer: coarse)").matches ? 16 : 14)), T = words[language];

// ---- projects, see store.js
let projects = [], current = null, ide = null, folder = null, hiding = 0;
/** Why this is not the page that was asked for. */
let lost = "";
const DOCS = document.querySelector('meta[name="codebude-server"]') ? "https://openpatch.github.io/codebude/" : new URL("../", root).href;
/** On a server (platform/server), projects belong to accounts; school.js does what that brings with it. Without an account they stay in this browser, as without a server. */
const server = document.querySelector('meta[name="codebude-server"]')?.content, school = server ? new (await import("./school.js")).School(server, {
  make, dialog, toast, settings, templates, look, go, openProject, showStart, showLost, projectParts, adoptProject, typeOf, typeName: type => T.types[type][0], lookEntries, showShell, libraryChoice, newTest, unzip, readScratch,
  get language() { return language; }, get ide() { return ide; }, get current() { return current; }, get projects() { return projects; }, get theme() { return theme; }, get lost() { return lost; },
}) : null;
const store = await school?.enter() ?? await browserStore(() => toast(T.blocked));
projects = await store.projects();
const pageOf = project => school?.isStudent && project.task ? addressOf("tasks", project.task) : addressOf("projects", project.id);

// ---- from page to page, see routes.ts
export const hasUnsavedTask = () => !!school?.hasUnsavedTask;
export const mayLeave = async () => !school || await school.mayLeave();

async function go(address, isInstead = false) {
  if (!await mayLeave()) return;
  if (routeOf(address)?.name === "login") {
    location.assign(address);
    return;
  }
  await navigate(address, isInstead || !store.isLasting);
}

export async function visit(route) {
  lost = "";
  if (current) {
    await ide.save();
    await school?.settle();
    // Leave the saved editor visible until the next view is ready.
    $("work").inert = true;
    releaseProject();
  }
  school?.leavePage();
  await show(route);
  school?.drawState();
}
/** Shows what an address stands for. */
async function show({ name, id, query }) {
  if (name === "projects") {
    const project = projects.find(p => p.id === id);
    return project ? openProject(project) : showLost(T.noProject);
  }
  if (school) return school.open({ name, id, query });
  return showStart();
}
/** The start page, which says why it is here instead of what was wanted. */
function showLost(text) {
  lost = text;
  return showStart();
}
document.addEventListener("click", e => {
  const link = e.target.closest?.("a[href]");
  if (!link || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || link.target || link.hasAttribute("download") || !routeOf(link.href)) return;
  e.preventDefault();
  if (link.href !== location.href || !store.isLasting) go(link.href);
});
// a page that the browser had put aside knows nothing of what has happened since
addEventListener("pageshow", e => { if (e.persisted) location.reload(); });

/** `isLoose`: opened for a look only, such as what a student has handed in. */
const keep = async project => { if (!project.isLoose) await store.put(project); };
/** After this time, the state before the next change becomes a version by itself. */
const VERSION_EVERY = 10 * 60 * 1000;

const freeName = name => {
  let free = name;
  for (let i = 2; projects.some(p => p.name === free); i++) free = `${name} ${i}`;
  return free;
};

async function addProject(name, { files, assets = {}, changes = null, time = Date.now(), folder = null, libraries = null }, open = true, isInstead = false) {
  const project = { id: crypto.randomUUID(), name: freeName(name), files, assets, changes, time, versioned: Date.now(), folder, libraries };
  projects.push(project);
  navigator.storage?.persist?.().catch(() => { }); // asks the browser not to clear them away
  await store.put(project);
  if (open) await go(pageOf(project), isInstead);
  return project;
}
/** From another store into this one. */
function adoptProject(p) { return addProject(p.name, p, false); }

let opening = 0;
/** Shows it on this page. */
async function openProject(project) {
  const mine = ++opening, loaded = loadIde();
  if (project.stub) {
    try { await store.load(project); } catch (e) {
      console.warn(e);
      return current ? toast(T.notHere) : showLost(T.notHere);
    }
    if (mine !== opening) return;
  }
  await loaded; // the element is defined by the IDE bundle
  releaseProject();
  current = project;
  ide = document.createElement("codebude-ide");
  ide.setAttribute("layout", "page");
  ide.setAttribute("name", project.name);
  ide.setAttribute("asset-library", new URL(school?.assetsFor(project) ?? "asset-library/library.json", root).href);
  if (project.libraries) ide.setAttribute("libraries", project.libraries.join(" "));
  const files = settings.get("files");
  if (files !== undefined) ide.showFiles = files === "yes";
  ide.addEventListener("codebude-files", e => settings.set("files", e.detail.shown ? "yes" : "no"));
  // where the reader is in a tutorial
  const step = `step/${project.id}`;
  if (project.id) ide.addEventListener("codebude-step", e => settings.set(step, e.detail.step));
  ide.storage = {
    load: () => project.changes,
    save(changes) {
      if (!projects.includes(project)) return; // deleted, or only to look at
      const before = project.changes ?? null, now = Date.now();
      if (!(now - project.versioned < VERSION_EVERY)) {
        project.versioned = now;
        store.addVersion(project.id, before).catch(e => console.warn("Codebude: no version was kept", e));
      }
      project.changes = changes;
      project.time = now;
      syncSoon();
      return store.put(project);
    },
  };
  clearShell();
  $("start").hidden = true;
  $("work").hidden = false;
  look();
  // the examples' pictures lie next to this file
  const assets = Object.fromEntries(Object.entries(project.assets).map(([path, from]) => [path, typeof from === "string" ? new URL(from, root).href : from]));
  ide.open({ files: project.files, assets, hidden: project.hidden, readonly: project.readonly, step: project.id ? settings.get(step, 1) : 1, compare: assets[project.template] ? { picture: assets[project.template] } : null });
  $("work").replaceChildren(ide, school?.panel(project) ?? "");
  $("work").inert = false;
  widths.disconnect();
  widths.observe(ide);
  school?.drawState();
  folder = project.folder ? new Folder(project.folder.handle, project.folder.known) : null;
  if (folder) connectFolder(false);
}

function releaseProject() {
  widths.disconnect();
  clearTimeout(syncing);
  ide = current = folder = null;
  isConnected = false;
}

async function showStart() {
  releaseProject();
  await look();
  $("work").replaceChildren();
  $("work").hidden = true;
  $("start").hidden = false;
}

/** Opens an .sb3 of Scratch 3: with its blocks, or turned into Java. */
async function openScratch(file) {
  const content = make("div", {}, ...Object.entries(T.scratchAs).map(([value, [title, about]], i) => make("label", { style: "display: block" }, make("input", { type: "radio", name: "scratch", value, checked: i === 0 }), " ", make("b", { textContent: title }), make("small", { textContent: about, style: "display: block; margin: 2px 0 10px 26px" }))));
  let as = "blocks";
  content.onchange = e => { as = e.target.value; };
  if (!await dialog({ title: T.scratchTitle, content })) return;
  if (as === "blocks") return openBlocks(file);
  toast(T.importing);
  const name = file.name.replace(/\.sb3$/i, "").slice(0, 60) || "Scratch";
  try {
    const { importScratch } = await import("./lib/sb3.js"), reference = await (await fetch(new URL("./standalone/scratch/api.json", root))).json();
    const found = await importScratch(new Uint8Array(await file.arrayBuffer()), { name, language, methods: [...new Set(reference.filter(r => r.class === "Sprite" || r.class === "Stage").map(r => r.name))] });
    if (!found) return toast(T.noScratch);
    await addProject(name, found);
    toast(T.imported(found.scripts, found.todos));
  } catch (e) {
    console.error(e);
    toast(T.noScratch);
  }
}
/** A program for the Calliope mini, from here or from MakeCode: its blocks are in the file. */
async function openHex(file) {
  try {
    const calliope = await import(new URL("./standalone/calliope/index.js", root).href), found = await calliope.openHex(new Uint8Array(await file.arrayBuffer()));
    if (!found) return toast(T.noHex);
    if (found.others.length) toast(T.hexExtensions(found.others.join(", ")));
    await addProject(found.name.slice(0, 60) || file.name.replace(/\.hex$/i, "") || T.untitled, { files: { "main.calliope": found.xml }, libraries: ["calliope"] });
  } catch (e) {
    console.error(e);
    toast(T.noHex);
  }
}
/** A project of Scratch as files. */
async function readScratch(bytes) {
  const { fromEntries } = await import(/* @vite-ignore */ new URL("./standalone/blockflow/project.js", root).href);
  return fromEntries(await unzip(bytes));
}
async function openBlocks(file) {
  try {
    const { files, assets, missing } = await readScratch(new Uint8Array(await file.arrayBuffer()));
    await addProject(file.name.replace(/\.sb3$/i, "").slice(0, 60) || T.untitled, { files, assets, libraries: ["blockflow"] });
    if (missing.length) toast(T.scratchMissing(missing.length));
  } catch (e) {
    console.error(e);
    toast(T.noScratch);
  }
}
async function openArchive(file) {
  if (/\.hex$/i.test(file.name)) return openHex(file);
  if (/\.sb3$/i.test(file.name)) return openScratch(file);
  const all = await unzip(new Uint8Array(await file.arrayBuffer())).catch(() => []), about = all.find(([path]) => path === BACKUP);
  if (about) return openBackup(all, JSON.parse(toText(about[1])));
  const found = await (await loadIde()).readProject(file);
  if (!found) return toast(T.noArchive);
  await addProject(file.name.replace(/\.zip$/i, "") || T.untitled, found);
}

const addExample = (t, isInstead) => addProject(t.name[language], t, true, isInstead);

/** The type of a project is chosen first, and stays. It is kept as a library, see types.js of the IDE. */
function typeOf(project) { return typeOfLibraries(project.libraries); }
/** `type`: already chosen. */
async function newProject(type = null) {
  const answer = await dialog({ title: type ? T.newOf(T.types[type][0]) : T.newTitle, name: freeName(T.untitled), kinds: type ?? true, ok: T.create });
  if (answer?.kind) await addProject(answer.name || T.untitled, templates.find(t => t.id === answer.kind));
}

// ---- libraries and unit tests
const LIBRARIES = ["scratch", "nrw", "junit", "zeichnen", "ui"];
const DEFAULT_LIBRARIES = ["scratch", "nrw", "junit"];
/** Checkboxes; `onChange` gets the names. Zeichnen is opt-in, like an explicit libraries attribute. */
function libraryChoice(libraries, onChange = () => { }) {
  const chosen = new Set(libraries ?? DEFAULT_LIBRARIES);
  return make("div", { className: "libraries" }, ...LIBRARIES.map(name => make("label", { className: "tick" }, make("input", { type: "checkbox", value: name, checked: chosen.has(name), onchange: e => {
    chosen[e.target.checked ? "add" : "delete"](name);
    onChange(LIBRARIES.filter(l => chosen.has(l)));
  } }), make("span", {}, T.libraryNames[name][0], make("small", { textContent: T.libraryNames[name][1] })))));
}
async function chooseLibraries() {
  let chosen = current.libraries ?? DEFAULT_LIBRARIES;
  const project = current, element = ide;
  if (!await dialog({ title: T.libraries.replace(" …", ""), text: T.librariesText, content: libraryChoice(chosen, l => { chosen = l; }) })) return;
  project.libraries = chosen;
  project.isRebased = true;
  await keep(project);
  if (ide === element) element.setAttribute("libraries", chosen.join(" "));
}
/** Writes a test for one of the program's classes. Returns its path, or null. */
async function newTest() {
  if (typeOf(current) === "python") return newPythonTest();
  const classes = testable(ide.files), element = ide;
  if (!classes.length) return toast(T.noTestable), null;
  const select = make("select", {}, ...classes.map(c => make("option", { value: c.name, textContent: `${c.name} (${T.testKinds[c.kind]})` })));
  if (!await dialog({ title: T.newTest.replace(" …", ""), text: T.newTestText, content: make("div", { className: "fields" }, make("label", {}, make("span", { textContent: T.testOf }), select)), ok: T.create }) || ide !== element) return null;
  const { path, text } = testFor(classes.find(c => c.name === select.value), language, ide.files);
  if (path in ide.files) return toast(T.testExists(path)), null;
  if (current.libraries && !current.libraries.includes("junit") && !current.task) {
    current.libraries = LIBRARIES.filter(l => l === "junit" || current.libraries.includes(l));
    current.isRebased = true;
    ide.setAttribute("libraries", current.libraries.join(" "));
  }
  ide.setFile(path, text);
  ide.showFile(path);
  await keep(current);
  return path;
}

async function newPythonTest() {
  const found = testableInPython(ide.files), element = ide;
  if (!found.length) return toast(T.noFunctions), null;
  const select = make("select", {}, ...found.map(f => make("option", { value: f.file, textContent: `${f.file} (${f.functions.map(x => x.name).join(", ")})` })));
  if (!await dialog({ title: T.newTest.replace(" …", ""), text: T.newTestText, content: make("div", { className: "fields" }, make("label", {}, make("span", { textContent: T.functionsOf }), select)), ok: T.create }) || ide !== element) return null;
  const { path, text } = pythonTestFor(found.find(f => f.file === select.value), language);
  if (path in ide.files) return toast(T.testExists(path)), null;
  ide.setFile(path, text);
  ide.showFile(path);
  await keep(current);
  return path;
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
    console.warn("Codebude: the folder", e);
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
    const found = await chosen.read(), project = (await loadIde()).toProject(found);
    if (!project) return toast(T.noJavaFolder);
    // the same paths as on the disk: nothing is taken off
    const plain = { files: Object.fromEntries(found.filter(f => isText(f[0])).map(([p, b]) => [p, toText(b)])), assets: Object.fromEntries(found.filter(f => !isText(f[0]))) };
    await addProject(chosen.name, { ...plain, libraries: project.libraries, folder: { handle: chosen.handle, known: chosen.known } });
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
const BACKUP = "codebude-backup.json";
async function backUp() {
  await ide?.save();
  const files = [], about = [], folders = new Set();
  for (const p of projects) {
    if (p.stub) try { await store.load(p); } catch { return toast(T.notHere); }
    let name = p.name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "project";
    for (let i = 2; folders.has(name); i++) name = name.replace(/ \(\d+\)$/, "") + ` (${i})`;
    folders.add(name);
    about.push({ name: p.name, folder: name, time: p.time, ...p.libraries ? { libraries: p.libraries } : {} });
    const { files: texts, assets, written } = withChanges(p, p.changes);
    for (const [path, text] of Object.entries(texts)) files.push([`${name}/${path}`, new TextEncoder().encode(text)]);
    for (const [path, from] of [...Object.entries(assets), ...written]) {
      if (typeof from !== "string") files.push([`${name}/${path}`, new Uint8Array(from.buffer, from.byteOffset, from.byteLength)]);
      else {
        const answer = await fetch(new URL(from, root)).catch(() => null);
        if (answer?.ok) files.push([`${name}/${path}`, new Uint8Array(await answer.arrayBuffer())]);
      }
    }
  }
  files.unshift([BACKUP, new TextEncoder().encode(JSON.stringify({ version: 1, projects: about }))]);
  saveAs(zip(files), `Codebude ${new Date().toISOString().slice(0, 10)}.zip`);
  for (const p of projects) {
    p.saved = Math.max(Date.now(), p.time);
    await store.put(p);
  }
  if (!ide) drawStart();
  toast(T.backedUp(about.length));
}
async function openBackup(all, { projects: list }) {
  for (const { name, folder, time, libraries } of list) {
    const files = all.filter(([path]) => path.startsWith(folder + "/")).map(([path, bytes]) => [path.slice(folder.length + 1), bytes]);
    await addProject(String(name), { files: Object.fromEntries(files.filter(f => isText(f[0])).map(([p, b]) => [p, toText(b)])), assets: Object.fromEntries(files.filter(f => !isText(f[0]))), time, libraries: Array.isArray(libraries) ? libraries.map(String) : null }, false);
  }
  if (current) await go(addressOf("home"));
  else look();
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
  const { files } = ide;
  const link = new URL("#p=" + await pack(JSON.stringify({ n: current.name, f: files, ...typeOf(current) === "java" ? {} : { l: typeOf(current) } })), addressOf("home")).href;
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
  history.replaceState(history.state, "", location.pathname + location.search);
  if (kind === "example") {
    const example = templates.find(t => t.id === value);
    if (example) await addExample(example, true);
    return !!example;
  }
  try {
    const { n, f, l } = JSON.parse(await unpack(value));
    if (!f || typeof f !== "object" || !Object.keys(f).length || Object.entries(f).some(([p, t]) => typeof t !== "string" || p.split("/").some(x => !x || x === ".."))) throw new Error("no project");
    await addProject(String(n || T.sharedName).slice(0, 60), { files: f, libraries: l !== "java" && Object.hasOwn(TYPES, l) ? [l] : null }, true, true);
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
  const type = typeOf(current), forType = list => list.filter(e => !e || hasEntry(type, e[0])).filter((e, i, all) => e || i && all[i - 1] && i < all.length - 1), names = ideLib().viewNames(language, current.libraries);
  return {
    file: forType([["new", leaving(() => newProject())], ["open", leaving(() => $("zip").click())], ["all", () => go(addressOf("home"))], null, ["rename", rename, "", null, !current.isLoose && !current.task], ["copy", leaving(copy)], ["export", async () => {
      const project = current;
      await ide.command("export");
      await ide.save();
      project.saved = Math.max(Date.now(), project.time); // the clock may have been changed
      await keep(project);
    }], ...canUseFolders() && !current.isLoose && !current.task ? [["openFolder", leaving(openFolder)], [folder ? isConnected ? "unlink" : "relink" : "linkFolder", linkFolder]] : [], ["backUp", backUp], null, ["saveVersion", saveVersion, "", null, !current.isLoose], ["versions", showVersions, "", null, !current.isLoose], null, ...ide.actions.filter(a => a.isExport).map(a => [a.id, command(a.id), "", null, a.isEnabled, a.menu]), ["gameHtml", game("html")], ["gameZip", game("zip")], ["share", share], ...school?.hasAccount && !current.isLoose ? [["gallery", () => school.askGallery(current)]] : [], null, ["libraries", chooseLibraries, "", null, !current.isLoose && !current.task], ["reset", command("reset")], ["delete", remove, "", null, !current.isLoose]]),
    editMenu: forType([["undo", command("undo"), "Ctrl+Z"], ["redo", command("redo"), "Ctrl+Y"], ["find", command("find"), "Ctrl+F"], null, ["newFile", command("new")], ["newPicture", command("new-picture")], ["newDrawing", command("new-drawing")], ["newSound", command("new-sound")], ["newMap", command("new-map")], ["newTutorial", command("new-tutorial")], ["newTest", newTest], ["insertPicture", command("insert-picture")], ["insertSound", command("insert-sound")], ["assetLibrary", command("asset-library")], ["upload", command("upload")], ["renameSymbol", command("rename-symbol"), "F2", null, true, type === "assembler" ? T.renameName : undefined], ["renameFile", command("rename")], ["removeFile", command("remove")]]),
    run: forType([["start", () => ide.run(), "F5"], ...ide.actions.filter(a => !a.isWithOutput && !a.isExport).map(a => [a.id, command(a.id), "", null, a.isEnabled, a.text]), ["test", () => ide.test()], ...hasEntry(type, "pause") ? [["pause", () => ide.pause()], ["resume", step(null)], ["over", step("over")], ["into", step("into")], ["out", step("out")]] : [], ["stop", () => ide.stop()]].map(m => [...m, ...m.length < 3 ? [""] : [], null, enabled[m[0]] ?? true]).concat(ide.views.includes("stage") ? [null, ["debugMode", command("debug-mode"), "F12", null, running && !paused]] : [])),
    view: [...ide.arrangements.map(a => [a, () => { ide.arrangement = a; }, "", ide.arrangement === a]), null, ...ide.views.map(v => [v, () => { ide.view = v; }, "", ide.view === v, true, names[v]]), ...ide.panels.filter(p => p !== "problems" && p !== "console").map(p => [p, () => { ide.panel = p; }, "", ide.panel === p, true, names[p]]), null,
      ...!ide.canShowFiles ? [] : [["showFiles", command("files"), "", ide.showFiles]],
      ["larger", () => resize(1)], ["smaller", () => resize(-1)], ["dark", switchTheme, "", theme === "dark"], ["other", switchLanguage], ...ide.views.includes("stage") ? [["stageFull", () => ide.command("stage-full"), "Alt+Enter"]] : [], ["full", () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()]],
    help: [["docs", () => open(DOCS, "_blank", "noopener")], ["keys", () => dialog({ title: T.keys, text: hasEntry(type, "pause") ? T.keysText : T.keysText.replace(/\nF9.*/, ""), only: true })]],
  };
};

/** Below this width of the IDE, the menus become one. */
const NARROW = 900;
const widths = new ResizeObserver(() => {
  const bar = document.querySelector(".menus"), isNarrow = !!ide && ide.clientWidth < NARROW;
  if (!bar || bar.classList.contains("narrow") === isNarrow) return;
  bar.close();
  bar.classList.toggle("narrow", isNarrow);
});
function drawMenus() {
  const bar = document.createElement("div"), logo = make("a", { className: "home", title: T.all, ariaLabel: T.all, href: addressOf("home") }, make("img", { src: new URL("logo-small.svg", root).href, alt: "" })), names = ["file", "editMenu", "run", "view", "help"];
  bar.className = "menus";
  bar.slot = "before";
  bar.role = "menubar";
  const close = () => { for (const b of bar.querySelectorAll("[aria-expanded=true]")) { b.ariaExpanded = "false"; b.nextElementSibling.replaceChildren(); b.nextElementSibling.hidden = true; } };
  const show = (button, first = false) => {
    close();
    const list = button.nextElementSibling;
    list.replaceChildren(...entries(button.dataset.menu, button));
    list.hidden = false;
    button.ariaExpanded = "true";
    if (first) list.querySelector("button:enabled")?.focus();
  };
  /** In a narrow window there is one menu with the names of the others, which open in its place. */
  const entries = (id, button) => {
    if (id === "all") return names.map(name => make("button", { type: "button", role: "menuitem", className: "more", onclick: () => {
      const list = button.nextElementSibling;
      list.replaceChildren(make("button", { type: "button", role: "menuitem", className: "back", textContent: T[name], onclick: () => show(button, true) }), make("hr"), ...entries(name, button));
      list.firstChild.focus();
    } }, T[name], symbols.down()));
    return menus()[id].map(entry => {
      if (!entry) return document.createElement("hr");
      const [name, action, keys = "", checked, enabled = true, text = T[name]] = entry, item = document.createElement("button"), hint = document.createElement("kbd");
      item.role = checked === undefined || checked === null ? "menuitem" : "menuitemradio";
      if (item.role === "menuitemradio") item.ariaChecked = String(checked);
      item.disabled = !enabled;
      hint.textContent = keys;
      item.append(text, hint);
      item.onclick = () => {
        close();
        action();
      };
      return item;
    });
  };
  bar.append(logo, ...["all", ...names].map(id => {
    const box = document.createElement("div"), button = document.createElement("button"), list = document.createElement("div");
    box.className = "menu";
    if (id === "all") {
      box.classList.add("all");
      button.append(symbols.burger());
      button.title = button.ariaLabel = T.menuName;
    } else button.textContent = T[id];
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
  }), make("button", { className: "folder", type: "button", hidden: true, onclick: () => isConnected ? syncFolder() : linkFolder() }), school?.hasAccount ? make("span", { className: "server", role: "status" }) : "");
  bar.onkeydown = e => {
    const heads = [...bar.querySelectorAll("[data-menu]")].filter(b => b.offsetParent), open = bar.querySelector("[aria-expanded=true]"), at = heads.indexOf(open ?? document.activeElement);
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
  bar.classList.toggle("narrow", ide.clientWidth > 0 && ide.clientWidth < NARROW);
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
  document.title = `${current.name} – Codebude`;
}
async function copy() {
  const { name, files, assets, libraries } = current, now = ide.changes;
  await addProject(T.copyOf(name), { files, assets, libraries, changes: now });
}
async function remove() {
  if (!await dialog({ title: T.delete.replace(" …", ""), text: T.deleteQuestion(current.name) })) return;
  const { id } = current;
  settings.forget(`step/${id}`);
  try { await store.delete(id); } catch (e) {
    console.warn(e);
    return toast(T.notDeleted);
  }
  projects.splice(projects.indexOf(current), 1);
  await go(addressOf("home"));
}

// ---- the start page
/** The entries every menu of a person ends with. */
function lookEntries() {
  return [
  { text: theme === "dark" ? T.toLight : T.toDark, action: switchTheme }, { text: T.docs, action: () => { location.href = DOCS; } }, null,
  { label: T.languageName }, ...[["en", "English"], ["de", "Deutsch"]].map(([l, text]) => ({ text, checked: l === language, action: () => { if (l !== language) switchLanguage(); } })),
  ];
}
/** Making and opening projects, those that `fits` lets through, and the examples. `first`: what comes before the own projects; `more`: buttons for those. */
function projectParts(fits, { first, more } = {}) {
  const time = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" });
  const order = Object.keys(TYPES);
  return [createElement(Projects, {
    T, account: school?.hasAccount, first, more,
    create: newProject, open: () => $("zip").click(), folder: canUseFolders() ? openFolder : undefined,
    endangered: school?.hasAccount ? 0 : endangered().length, backup: backUp,
    filter: settings.get("examples", ""), saveFilter: type => settings.set("examples", type),
    projects: projects.filter(fits).sort((a, b) => b.time - a.time).map(p => ({
      type: typeOf(p), title: p.name, action: pageOf(p),
      about: (p.folder ? T.inFolder(p.folder.handle.name) + " · " : "") + T.changed(time.format(p.time)),
    })),
    examples: templates.filter(t => !t.isEmpty).map(t => ({
      type: typeOf(t), title: t.name[language], about: t.about[language], action: () => addExample(t),
    })).sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type)),
  })];
}
function drawStart() {
  if (school) return school.draw();
  const parts = projectParts(() => true);
  if (lost) parts.unshift(make("p", { className: "notice", textContent: lost }));
  showShell({ name: "Codebude", home: addressOf("home"), menuLabel: T.settingsName, entries: lookEntries, T }, ...parts);
}

function toast(text) {
  $("toast").textContent = text;
  $("toast").classList.add("shown");
  clearTimeout(hiding);
  hiding = setTimeout(() => $("toast").classList.remove("shown"), 5000);
}

/** `job`: done after OK while the dialog stays open and the button says `busy`; it closes when the answer is true. */
function dialog({ title, text = "", name = null, kinds = false, ok = T.ok, only = false, content = null, job = null, busy = ok }) {
  const box = document.querySelector("dialog"), form = box.querySelector("form");
  box.querySelector("h1").textContent = title;
  box.querySelector("p").textContent = text;
  $("content").replaceChildren(...content ? [content] : []);
  $("name-row").hidden = name === null;
  $("name").value = name ?? "";
  $("name-row").firstElementChild.textContent = T.name;
  let typed = false;
  $("name").oninput = () => { typed = true; };
  $("kinds").hidden = true;
  /** The type comes first, unless it is known. */
  const asksType = kinds === true;
  $("types").hidden = !asksType;
  $("ok").disabled = asksType;
  if (asksType) $("name-row").hidden = true;
  $("types").replaceChildren(...!asksType ? [] : Object.keys(TYPES).map(type => make("label", {}, typeIcon(type), make("input", { type: "radio", name: "type", value: type, onchange: () => {
    // then the rest, which depends on it
    $("name-row").hidden = $("kinds").hidden = $("ok").disabled = false;
    showKinds(type);
    $("name").select();
  } }), make("b", { textContent: T.types[type][0] }), make("small", { textContent: T.types[type][1] }))));
  $("kinds").replaceChildren();
  const showKinds = type => $("kinds").replaceChildren(...templates.filter(t => typeOf(t) === type).map((t, i) => {
    const label = document.createElement("label"), input = Object.assign(document.createElement("input"), { type: "radio", name: "kind", value: t.id, checked: i === 0 }), info = document.createElement("small");
    info.textContent = t.about[language];
    input.onchange = () => { if (!typed) $("name").value = freeName(i ? t.name[language] : T.untitled); };
    label.append(input, t.name[language], info);
    return label;
  }));
  if (kinds && !asksType) {
    $("kinds").hidden = false;
    showKinds(kinds);
  }
  $("cancel").textContent = T.cancel;
  $("cancel").hidden = only;
  $("cancel").onclick = () => box.close("");
  $("ok").textContent = ok;
  box.returnValue = "";
  return new Promise(resolve => {
    let isOpen = true, isBusy = false;
    form.onsubmit = !job ? null : async e => {
      e.preventDefault();
      if (isBusy) return;
      isBusy = $("ok").disabled = $("cancel").disabled = true;
      $("ok").textContent = busy;
      let isDone = false;
      try { isDone = await job(); } finally {
        isBusy = false;
        // it may have been closed with Escape, and show something else by now
        if (isOpen) {
          $("ok").disabled = $("cancel").disabled = false;
          $("ok").textContent = ok;
          if (isDone) box.close("ok");
        }
      }
    };
    box.onclose = () => {
      isOpen = $("cancel").disabled = false;
      form.onsubmit = null;
      $("content").replaceChildren();
      resolve(box.returnValue === "ok" ? { name: $("name").value.trim(), kind: $("kinds").querySelector(":checked")?.value } : null);
    };
    box.showModal();
    if (asksType) $("types").querySelector("input").focus();
    else if (name !== null) $("name").select();
    else (only ? $("ok") : $("cancel")).focus();
  });
}

// ---- look
function look() {
  T = words[language];
  document.documentElement.lang = language;
  document.documentElement.dataset.theme = theme;
  document.title = current ? `${current.name} – Codebude` : "Codebude";
  if (!ide) return drawStart();
  ide.setAttribute("lang", language);
  ide.setAttribute("theme", theme);
  ide.style.setProperty("--codebude-code-size", size + "px");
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
    if (school?.hasAccount) ide?.save().then(() => store.flush());
    else toast(store.isLasting ? T.saved : T.noStore);
  }
}, true);
addEventListener("hashchange", openLink);

export async function ready() {
  await openLink();
  school?.drawState();
  document.documentElement.dataset.ready = "";
  $("boot").remove();
  const text = settings.get("toast");
  settings.set("toast", "");
  if (text) toast(text);
  if (!store.isLasting) toast(T.noStore);
}

// without a connection: see scripts/offline.mjs. Not on localhost, where files change all the time.
if ("serviceWorker" in navigator && (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname) || /[?&]offline\b/.test(location.search))) {
  // the page comes first, then the rest is loaded for later
  setTimeout(() => navigator.serviceWorker.register(new URL("sw.js", root)).catch(e => console.warn("Codebude: not available offline", e)), 4000);
}

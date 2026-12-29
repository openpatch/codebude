// The types of projects. A project says which one it is with its libraries: "web", "python", "sql", "typst", "p5", "openscad", "pythonscad", "ev3", "calliope", "blockflow" or "assembler"; anything else is Java.
import { findMains, findTests } from "@code-bude/jaja";
import { isCollected, isJava, shortName, zip } from "./files.js";
import { ASSEMBLER_NAMES } from "./assembler-language.js";
import { STARTS } from "./type-files.js";
import { SketchRunner, isSketch } from "./p5.js";
import { drawsInPython, findPythonTests } from "./python.js";
import { WebRunner, isPage, isWebSource } from "./web.js";

const is = pattern => path => pattern.test(path);
const isPython = is(STARTS.python), isSql = is(STARTS.sql), isTypst = is(STARTS.typst), isRobot = is(STARTS.ev3), isModel = is(STARTS.openscad), isCalliope = is(STARTS.calliope), isAssembler = is(STARTS.assembler), isSprite = path => STARTS.blockflow.test(path) && !isCollected(path);
const JAVA_NAMES = new Set("abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new null package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false".split(" "));

/** A runner of its own package, loaded when a project needs it. */
const loaded = new Map();
const load = (name, from) => {
  if (!loaded.has(name)) loaded.set(name, from().catch(e => {
    loaded.delete(name); // the next project tries again
    throw e;
  }));
  return loaded.get(name).then(m => m.default);
};

/**
 * Packages that do not come with the IDE. Blockflow is under another license (AGPL-3.0-only), so whoever wants it adds it:
 * `CodebudeIde.blockflow = () => import("@code-bude/blockflow")`. The ready-made app has it beside the IDE.
 */
export const extras = { blockflow: null };
export const loadBlockflow = () => load("blockflow", () => extras.blockflow ? extras.blockflow() : import("@code-bude/blockflow"));

/**
 * `isSource`: files that are compiled; `isStart`: files of which one has to stay; `isMain(files, path)`: where to begin;
 * `runner(options)`: an object with the methods of `Jaja` that the IDE uses; it is not there for Java, whose runner depends on the libraries.
 * `isShown`: running means showing something until it is stopped (a page, tables, a document); `isLive`: it then follows what is typed.
 * `draws(files)`: whether there will be a picture; `findTests(files)`: { file, name, tests … }, missing where there are no tests.
 * `asks`: the console takes lines of this language meanwhile (live-console.js). `names`: names in the code can be followed and changed.
 * `isQuiet`: programs do not write to the console, so that it stays closed.
 * `idle()` of a runner: what the stage shows before the first run.
 * `isLight`: loads nothing, so that it need not be announced. `isWeb`: runs as a page in a frame; `isSolid`: a model with light and shadow; `hasBrowser`: with an address bar of its own.
 * `editor()`: the class of an editor that shows the sources as blocks, in every layout and never as text; it is asked for with a file, not with a project. It gets this type's runner.
 * `namesFiles`: sources name other files, which are completed. `hasTables`: the diagram shows the tables of a database.
 * `ui`: what a full page has around the editor. `panels`: the panels below, in this order: "problems", "console", "classes", "objects", or { id, create(runner) }, one of its own: an element, with a name in text.js (`panels`)
 * and a symbol in icons.js. Mistakes are written to the console where there are no "problems"; a console that is not named is there when it has text. `opens`: the panel that is open at first.
 * `files`: "several": the file tree is there from the second file on; "closed": it is closed at the beginning, because the files are at hand elsewhere. A page can leave out panels and the tree with the attributes `panels` and `file-tree`.
 * `assets`: what is offered of the asset library, in this order; without it there is no button. Projects with sprites have it below the stage.
 * `actions`: what only this type can do, with texts in text.js (`actions`: button, explanation, entry of a menu) and a symbol in icons.js. `id`: also its name for `command`; `isPossible()`: whether this browser can do it.
 * It is done by `inEditor`: the method of `editor` that does it and says how it went, or by `save(runner, { contents, sources, current, name })`: the bytes of a file, null if there is nothing to save, or { problem }, a name in text.js
 * (`exportProblems`). The file is called like the project, or `name`, with `ending`. `isWithOutput`: its button is above the output instead of beside Run. `isExport`: an entry for the menu with the files; without `isWithOutput` it has no button.
 * `capture(files, options)` of a runner: { canvas, width, height }, a picture of what these files show, for comparing with a template.
 */
const ALL = ["costumes", "backdrops", "sounds", "files"], TEXT = ["problems", "console"], CLASSES = [...TEXT, "classes", "objects"];
const stl = { id: "export-stl", isExport: true, name: "model", ending: ".stl", mime: "model/stl", save: async (runner, { contents }) => await runner.export(await contents()) };

export const types = {
  java: {
    ending: ".java", isSource: isJava, isStart: isJava, isMain: (files, path) => findMains({ [path]: files[path] }).length > 0, findTests,
    starter: { "Main.java": "public class Main {\n  public static void main(String[] args) {\n    \n  }\n}\n" }, draws: files => Object.values(files).some(text => /\b(?:org\.openpatch\.scratch|zeichnen|turtle|farbmanagment)\b/.test(text)), names: true, hasPause: true, archive: "java", ui: { panels: CLASSES, assets: ALL },
    isName: text => /^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(text) && !JAVA_NAMES.has(text), isFileName: path => /^[\p{L}_][\p{L}\p{N}_]*\.java$/u.test(shortName(path)),
  },
  web: {
    ending: ".html", isSource: isWebSource, isStart: isPage, isMain: (files, path) => path === "index.html",
    starter: { "index.html": "<!doctype html>\n<html>\n<head>\n  <meta charset=\"utf-8\">\n  <title></title>\n</head>\n<body>\n  \n</body>\n</html>\n" },
    isShown: true, isLive: true, asks: "js", isLight: true, isWeb: true, hasBrowser: true, namesFiles: true, archive: "website", ui: { panels: TEXT, assets: ALL }, runner: async options => new WebRunner(options),
  },
  p5: {
    ending: ".js", isSource: isWebSource, isStart: isSketch, isMain: (files, path) => path === "sketch.js", starter: { "sketch.js": "function setup() {\n  createCanvas(400, 400);\n}\n\nfunction draw() {\n  background(220);\n}\n" },
    isShown: true, isLive: true, asks: "js", isWeb: true, namesFiles: true, archive: "sketch", ui: { panels: TEXT, assets: ALL },
    runner: async options => new SketchRunner(options, await (await load("p5", () => import("@code-bude/p5")))()),
  },
  python: {
    ending: ".py", isSource: isPython, isStart: isPython, isMain: (files, path) => path === "main.py", starter: { "main.py": "\n" }, findTests: findPythonTests, draws: drawsInPython, names: true, hasPause: "Suspending" in WebAssembly, archive: "python", ui: { panels: CLASSES, assets: ALL },
    isName: text => /^[\p{L}_][\p{L}\p{N}_]*$/u.test(text) && !/^(False|None|True|and|as|assert|async|await|break|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|nonlocal|not|or|pass|raise|return|try|while|with|yield)$/.test(text),
    runner: async options => new (await load("python", () => import("@code-bude/python")))({ ...options, findTests: findPythonTests }),
  },
  sql: {
    ending: ".sql", isSource: isSql, isStart: isSql, isMain: (files, path) => !/(^|\/)setup\.sql$/i.test(path), starter: { "main.sql": "\n" }, isShown: true, asks: "sql", hasTables: true, archive: "sql", ui: { panels: [...TEXT, "classes"], assets: ["files"] },
    actions: [{ id: "export-database", isExport: true, name: "database", ending: ".sqlite", save: runner => runner.save() }],
    runner: async options => new (await load("sql", () => import("@code-bude/sql")))(options),
  },
  typst: {
    ending: ".typ", isSource: isTypst, isStart: isTypst, isMain: (files, path) => path === "main.typ", starter: { "main.typ": "\n" }, isShown: true, isLive: true, namesFiles: true, archive: "typst", ui: { panels: TEXT, assets: ["costumes", "backdrops", "files"] },
    actions: [{ id: "export-pdf", isWithOutput: true, isExport: true, name: "document", ending: ".pdf", mime: "application/pdf", save: async (runner, { contents }) => await runner.pdf(await contents()) }],
    runner: async options => new (await load("typst", () => import("@code-bude/typst")))(options),
  },
  openscad: {
    ending: ".scad", isSource: isModel, isStart: isModel, isMain: (files, path) => path === "main.scad", starter: { "main.scad": "\n" }, isShown: true, isLive: true, isSolid: true, namesFiles: true, archive: "model", ui: { panels: TEXT, assets: ["files"] }, actions: [stl],
    runner: async options => new (await load("openscad", () => import("@code-bude/openscad")))(options),
  },
  pythonscad: {
    ending: ".py", isSource: isPython, isStart: isPython, isMain: (files, path) => path === "main.py", starter: { "main.py": "from pythonscad import *\n\n" }, isShown: true, isLive: true, isSolid: true, archive: "model", ui: { panels: TEXT, assets: ["files"] }, actions: [stl],
    runner: async options => new (await load("pythonscad", async () => ({ default: (await import("@code-bude/openscad")).PythonScad })))(options),
  },
  ev3: {
    ending: ".blocks", isSource: isRobot, isStart: isRobot, isMain: (files, path) => path === "main.blocks", starter: { "main.blocks": "" }, isShown: true, isQuiet: true, archive: "ev3", ui: { panels: ["console"], files: "several" },
    editor: () => load("edit-blocks", async () => ({ default: (await import("./edit-blocks.js")).BlocksEditor })),
    runner: async options => new (await load("ev3", () => import("@code-bude/ev3")))(options),
  },
  calliope: {
    ending: ".calliope", isSource: isCalliope, isStart: isCalliope, isMain: (files, path) => path === "main.calliope", starter: { "main.calliope": "" }, isShown: true, isQuiet: true, archive: "calliope", ui: { panels: ["console"], files: "several" },
    // its blocks are made with another Blockly
    editor: () => load("edit-calliope", async () => ({ default: (await import("./edit-calliope.js")).BlocksEditor })),
    // only browsers made from Chromium can send it
    actions: [{ id: "to-board", inEditor: "toBoard", isPossible: () => !!navigator.usb }, { id: "to-file", inEditor: "toFile" }],
    // the simulator is a page: it runs where websites run
    runner: async options => new (await load("calliope", () => import("@code-bude/calliope")))({ ...options, page: new WebRunner(options) }),
  },
  blockflow: {
    ending: "/code.scratch", hasSprites: true, isSource: isSprite, isStart: isSprite, isMain: (files, path) => isSprite(path) && !/(^|\/)Stage\/code\.scratch$/i.test(path), starter: { "Stage/code.scratch": "", "Sprite/code.scratch": "" }, isShown: true, isQuiet: true, archive: "blocks", ui: { panels: [], files: "closed" },
    actions: [{ id: "export-sb3", isExport: true, name: "project", ending: ".sb3", save: async (runner, { contents }) => { const entries = runner.entries(await contents()); return entries ? zip(entries) : undefined; } }],
    runner: async options => new (await loadBlockflow())(options),
  },
  assembler: {
    ending: ".asm", isSource: isAssembler, isStart: isAssembler, isMain: (files, path) => path === "main.asm", starter: { "main.asm": "        HALT\n" }, draws: () => true, names: true, hasPause: true, archive: "assembler", ui: { panels: [...TEXT, { id: "memory", create: runner => runner.view.memoryPanel() }], opens: "memory" },
    actions: [{ id: "export-gb", isExport: true, name: "mini-pc", ending: ".gb", save: (runner, { sources, current, name }) => { const { bytes, problem } = runner.gameBoy(sources, current, name); return bytes ?? { problem }; } }],
    isName: text => /^[\p{L}_][\p{L}\p{N}_]*$/u.test(text) && !ASSEMBLER_NAMES.test(text),
    runner: async options => new (await load("assembler", () => import("@code-bude/assembler")))(options),
  },
};

/** The type of a project with these libraries. */
export const typeOf = libraries => (libraries ?? []).find(l => l !== "java" && Object.hasOwn(types, l)) ?? "java";
/** The type whose editor shows this file as blocks, or undefined. */
export const typeWithEditor = path => Object.values(types).find(t => t.editor && t.isSource(path));
/** The type of a project with these files, or null. `wanted` comes first if there is a file for it. */
export function typeOfFiles(paths, wanted = null) {
  const order = [wanted, "java", "python", "web", "typst", "sql", "openscad", "p5", "ev3", "calliope", "blockflow", "assembler"].filter(Boolean);
  return order.find(t => paths.some(types[t].isStart)) ?? null;
}

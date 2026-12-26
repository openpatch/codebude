// p5.js projects: the page around the sketch and the library come from here, so that a project is only its scripts.
import { WebRunner, isPage } from "./web.js";

const isScript = path => /\.js$/i.test(path);
export const isSketch = path => isScript(path) || isPage(path);
const LIBRARY = "p5.min.js", MARK = "<!-- made by Codebude for the sketch -->";
const texts = {
  en: { preload: "p5.js 2 has no preload()", about: "Make setup wait instead: async function setup() { picture = await loadImage(\"cat.png\"); … }", constant: "constant" },
  de: { preload: "In p5.js 2 gibt es kein preload()", about: "Lass stattdessen setup warten: async function setup() { bild = await loadImage(\"katze.png\"); … }", constant: "Konstante" },
};
const escaped = text => text.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

/** The page for a project without one: all scripts, sketch.js last. */
function pageFor(paths, title) {
  const scripts = paths.filter(p => isScript(p) && !/(^|\/)p5(\.min)?\.js$/.test(p)).sort((a, b) => (a === "sketch.js") - (b === "sketch.js") || a.localeCompare(b));
  return `<!doctype html>\n<html>\n<head>\n  ${MARK}\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width">\n  <title>${escaped(title)}</title>\n  <style>\n    html, body { height: 100%; margin: 0; }\n    body { display: flex; flex-direction: column; align-items: center; justify-content: safe center; font-family: system-ui, sans-serif; }\n    canvas { display: block; }\n  </style>\n${paths.filter(p => /\.css$/i.test(p)).map(p => `  <link rel="stylesheet" href="${escaped(p)}">\n`).join("")}  <script src="${LIBRARY}"></script>\n${scripts.map(p => `  <script src="${escaped(p)}"></script>\n`).join("")}</head>\n<body>\n</body>\n</html>\n`;
}
/** A few drawing commands without setup() get one, on their first line: the others keep their numbers. */
const withSetup = text => !text.trim() || /\b(setup|draw)\b|\bnew\s+p5\b/.test(text) ? text : `function setup() { createCanvas(400, 400); ${text}\n}`;

/** `files`: Map of path to text or bytes. The same with what a browser needs. */
export function complete(files, library, title = "p5.js") {
  const all = new Map(files);
  if (typeof all.get("index.html") !== "string") all.set("index.html", pageFor([...files.keys()], title));
  // pages from p5's own editor fetch the library from elsewhere
  else all.set("index.html", all.get("index.html").replace(/(<script\b[^>]*\bsrc\s*=\s*["'])https?:\/\/[^"']*\/p5(?:\.min)?\.js(?=["'])/gi, `$1${LIBRARY}`));
  for (const name of [LIBRARY, "p5.js"]) if (!all.has(name)) all.set(name, library);
  if (typeof all.get("sketch.js") === "string") all.set("sketch.js", withSetup(all.get("sketch.js")));
  return all;
}
/** Takes out again what `complete` has put into a project that was saved. */
export function withoutPage(files) {
  if (!files["index.html"]?.includes(MARK)) return false;
  delete files["index.html"];
  delete files[LIBRARY];
  return true;
}

export class SketchRunner extends WebRunner {
  #isGerman; #part;

  constructor(options, part) {
    super(options);
    this.#isGerman = options.isGerman;
    this.#part = part;
  }
  mainOf() { return "index.html"; }
  async compile(files) {
    const program = await super.compile(files), T = texts[this.#isGerman() ? "de" : "en"];
    for (const [file, text] of Object.entries(files)) {
      const at = isScript(file) ? /^[ \t]*(?:async\s+)?function\s+preload\s*\(/m.exec(text)?.index : undefined;
      if (at !== undefined) program.messages.push({ file, line: text.slice(0, at).split("\n").length, column: 1, text: T.preload, title: T.preload, about: T.about, error: true, imports: [], fixes: [] });
    }
    return { ...program, mains: ["index.html"] };
  }
  open(options) { return super.open({ ...options, isBare: true, prepare: files => complete(files, this.#part.library) }); }
  capture(files, options) { return super.capture(complete(files, this.#part.library), { width: 800, height: 600, ...options, isSketch: true }); }
  /** What a ZIP of the project needs to run without Codebude: [path, content]. */
  extras(files, title) { return [...complete(files, this.#part.library, title)].filter(([p]) => p === LIBRARY || p === "index.html" && !files.has(p)); }

  async complete(files, file, position) {
    if (!isScript(file)) return null;
    const text = files[file] ?? "", before = text.slice(0, position), word = /[\w$]*$/.exec(before)[0], start = before.slice(0, before.length - word.length), from = start.length;
    const offer = list => list.map(([label, signature, about, type]) => ({ label, type, detail: signature === label ? type === "constant" ? texts[this.#isGerman() ? "de" : "en"].constant : "" : signature.slice(label.length), about, ...type === "function" || type === "method" ? { insert: label + "()", cursor: label.length + (signature.endsWith("()") ? 2 : 1) } : {} }));
    const owner = /([\w$]+)\.$/.exec(start)?.[1];
    if (owner) return new RegExp(`(?<![\\w$])${owner.replaceAll("$", "\\$")}\\s*=\\s*(createVector|p5\\s*\\.\\s*Vector\\s*\\.)`).test(text) ? { from, items: offer(this.#part.names.vector) } : null;
    if (!word || /[.\w$]$/.test(start)) return null;
    const own = new Set([...text.matchAll(/\b(?:let|const|var|function|class)\s+([\w$]+)/g)].map(m => m[1])), rank = { function: 0, variable: 1, constant: 2 };
    return { from, items: offer(this.#part.names.all.filter(n => !own.has(n[0])).toSorted((a, b) => rank[a[3]] - rank[b[3]] || a[0].length - b[0].length)) };
  }
}

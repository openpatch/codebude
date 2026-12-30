// Web projects: HTML, CSS and JavaScript. `WebRunner` has the same methods as `Jaja`, the runner for Java, as far as the IDE uses them.
import { cssLanguage } from "@codemirror/lang-css";
import { htmlLanguage } from "@codemirror/lang-html";
import { javascriptLanguage } from "@codemirror/lang-javascript";
import { relativePath, resolvePath } from "./files.js";
import { icon } from "./icons.js";
import { boot, frameDocument } from "./web-boot.js";
import { prepareTyped } from "./live-console.js";

export const isWebSource = path => /\.(html?|css|m?js)$/i.test(path);
export const isPage = path => /\.html?$/i.test(path);
const isScript = path => /\.m?js$/i.test(path);

const TYPES = {
  html: "text/html", htm: "text/html", css: "text/css", js: "text/javascript", mjs: "text/javascript", json: "application/json", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp",
  avif: "image/avif", ico: "image/x-icon", bmp: "image/bmp", mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", m4a: "audio/mp4", mp4: "video/mp4", webm: "video/webm", ttf: "font/ttf", otf: "font/otf", woff: "font/woff", woff2: "font/woff2",
  xml: "application/xml", md: "text/markdown", txt: "text/plain", csv: "text/csv",
};
const typeOf = path => TYPES[path.slice(path.lastIndexOf(".") + 1).toLowerCase()] ?? "application/octet-stream";

const texts = {
  en: {
    value: "Value", back: "Back", forward: "Forward", reload: "Load again", address: "Address", full: "Full screen", pages: "Pages of this website", gone: "Page not found", goneAbout: "This website has no page §. Check the link: capital letters and folders count.",
    missing: "There is no file §.", notLoaded: "§ was not loaded.", notAllowed: "§ is on another website and is not loaded here. Put the file into the project.", noPlace: "This link leads nowhere: §", noServer: "A server would now get: § – there is none here.",
    endless: "This loop does not end, so the page was stopped.", tooMuch: "(more output left out)",
    file: p => `There is no file ${p}`, fileAbout: "Check the name and the folder. Capital letters count.", mean: p => `Did you mean ${p}?`, use: p => `Use ${p}`,
    noOpen: t => `</${t}> closes nothing`, noOpenAbout: t => `There is no open <${t}> here. Remove this tag, or check the order: what was opened last is closed first.`,
    noClose: t => `<${t}> is not closed`, noCloseAbout: t => `Write </${t}> where the element ends.`,
    css: "This is not CSS that a browser understands", cssAbout: "A rule looks like this: p { color: red; } – is a colon, a semicolon or a bracket missing, here or in the line before?",
    js: "This is not JavaScript that a browser understands", jsAbout: "Is a bracket, a quotation mark or an operator missing, here or in the line before?",
    words: [
      [/(\S+) is not defined|Can't find variable: (\S+)/, n => `Nothing has the name ${n}. Check the spelling; a text needs quotation marks.`],
      [/(?:of null|(?:is|of) null|null is not an object)/, () => "Something was not found, often by querySelector or getElementById. Check the id. If the script is in the <head>, it runs before the page is there: write <script src=\"…\" defer>."],
      [/(?:of undefined|is undefined|undefined is not an object)/, () => "Something has no value yet. Print it with console.log before this line."],
      [/(\S+) is not a function/, n => `${n} cannot be called. Check the spelling of the name before the brackets.`],
      [/Assignment to constant|invalid assignment to const|readonly property/, () => "What was declared with const cannot be changed. Use let."],
      [/already been declared|redeclaration|duplicate variable/, () => "This name is declared twice. Leave out let or const the second time."],
      [/call stack|too much recursion/i, () => "A function calls itself without an end."],
    ],
  },
  de: {
    value: "Wert", back: "Zurück", forward: "Vorwärts", reload: "Neu laden", address: "Adresse", full: "Vollbild", pages: "Seiten dieser Website", gone: "Seite nicht gefunden", goneAbout: "Diese Website hat keine Seite §. Prüfe den Link: Groß- und Kleinschreibung und Ordner zählen.",
    missing: "Die Datei § gibt es nicht.", notLoaded: "§ wurde nicht geladen.", notAllowed: "§ liegt auf einer anderen Website und wird hier nicht geladen. Lege die Datei ins Projekt.", noPlace: "Dieser Link führt nirgendwohin: §", noServer: "Ein Server bekäme jetzt: § – hier gibt es keinen.",
    endless: "Diese Schleife endet nicht, deshalb wurde die Seite angehalten.", tooMuch: "(weitere Ausgaben weggelassen)",
    file: p => `Die Datei ${p} gibt es nicht`, fileAbout: "Prüfe den Namen und den Ordner. Groß- und Kleinschreibung zählt.", mean: p => `Meinst du ${p}?`, use: p => `${p} verwenden`,
    noOpen: t => `</${t}> schließt nichts`, noOpenAbout: t => `Hier ist kein <${t}> offen. Entferne das Tag oder prüfe die Reihenfolge: Was zuletzt geöffnet wurde, wird zuerst geschlossen.`,
    noClose: t => `<${t}> wird nicht geschlossen`, noCloseAbout: t => `Schreibe </${t}> dorthin, wo das Element endet.`,
    css: "Das ist kein CSS, das ein Browser versteht", cssAbout: "Eine Regel sieht so aus: p { color: red; } – fehlt ein Doppelpunkt, ein Semikolon oder eine Klammer, hier oder in der Zeile davor?",
    js: "Das ist kein JavaScript, das ein Browser versteht", jsAbout: "Fehlt eine Klammer, ein Anführungszeichen oder ein Rechenzeichen, hier oder in der Zeile davor?",
    words: [
      [/(\S+) is not defined|Can't find variable: (\S+)/, n => `Nichts hat den Namen ${n}. Prüfe die Schreibweise; ein Text braucht Anführungszeichen.`],
      [/(?:of null|(?:is|of) null|null is not an object)/, () => "Etwas wurde nicht gefunden, oft von querySelector oder getElementById. Prüfe die id. Steht das Skript im <head>, läuft es, bevor die Seite da ist: Schreibe <script src=\"…\" defer>."],
      [/(?:of undefined|is undefined|undefined is not an object)/, () => "Etwas hat noch keinen Wert. Gib es vor dieser Zeile mit console.log aus."],
      [/(\S+) is not a function/, n => `${n} lässt sich nicht aufrufen. Prüfe die Schreibweise des Namens vor den Klammern.`],
      [/Assignment to constant|invalid assignment to const|readonly property/, () => "Was mit const angelegt wurde, lässt sich nicht ändern. Nimm let."],
      [/already been declared|redeclaration|duplicate variable/, () => "Dieser Name wird zweimal angelegt. Lass beim zweiten Mal let oder const weg."],
      [/call stack|too much recursion/i, () => "Eine Funktion ruft sich ohne Ende selbst auf."],
    ],
  },
};

/** What a crash means, or "". */
export function explainWebError(text, isGerman) {
  for (const [pattern, say] of texts[isGerman ? "de" : "en"].words) {
    const found = pattern.exec(text);
    if (found) return say(...found.slice(1).filter(Boolean));
  }
  return "";
}

const languageOf = path => isPage(path) ? htmlLanguage : isScript(path) ? javascriptLanguage : cssLanguage;
const LOADS = { src: null, href: ["link", "image", "use"], "xlink:href": ["image", "use"], poster: ["video"], data: ["object"] };
const unquoted = text => /^["']/.test(text) ? [text.slice(1, text.length > 1 && text.at(-1) === text[0] ? -1 : undefined), 1] : [text, 0];

/** Attributes with the address of a file: { tag, name, value, from, to }. `from` and `to`: without quotation marks. */
function addresses(tree, text) {
  const found = [];
  tree.iterate({ enter(n) {
    if (n.name !== "Attribute") return;
    const name = text.slice(n.node.firstChild.from, n.node.firstChild.to).toLowerCase(), v = n.node.lastChild, isLink = name === "href";
    if (!(name in LOADS) || !/AttributeValue$/.test(v.name)) return;
    const tagName = n.node.parent.getChild("TagName"), tag = tagName ? text.slice(tagName.from, tagName.to).toLowerCase() : "", [value, skip] = unquoted(text.slice(v.from, v.to));
    const isLoaded = !LOADS[name] || LOADS[name].includes(tag);
    if (isLoaded && tag !== "iframe" || isLink && tag === "a") found.push({ tag, name, value, isLoaded, from: v.from + skip, to: v.from + skip + value.length });
  } });
  return found;
}

/** What is wrong in the files of a project, as the IDE shows it. */
export function check(files, isThere, paths, isGerman) {
  const T = texts[isGerman ? "de" : "en"], found = [];
  for (const [path, text] of Object.entries(files)) {
    const tree = languageOf(path).parser.parse(text), seen = new Set();
    const add = (at, title, about, fixes = []) => {
      const before = text.slice(0, at).split("\n");
      found.push({ file: path, line: before.length, column: before.at(-1).length + 1, text: title, title, about, error: true, imports: [], fixes });
    };
    const blockOf = node => {
      for (let n = node; n; n = n.parent) if (n.name === "Script" || n.name === "StyleSheet") return n;
      return null;
    };
    tree.iterate({ enter(n) {
      if (n.name === "MismatchedCloseTag") {
        const t = /[\w-]+/.exec(text.slice(n.from, n.to))?.[0] ?? "";
        add(n.from, T.noOpen(t), T.noOpenAbout(t));
        return false;
      }
      if (!n.type.isError) return;
      const block = blockOf(n.node);
      if (block) {
        // what follows the first is often only its echo
        if (seen.has(block.from)) return;
        seen.add(block.from);
        const at = n.from === n.to ? n.from - (/\s*$/.exec(text.slice(block.from, n.from))?.[0].length ?? 0) : n.from;
        return void (block.name === "Script" ? add(at, T.js, T.jsAbout) : add(at, T.css, T.cssAbout));
      }
      const open = n.node.parent?.name === "Element" && n.node.parent.firstChild, name = open && open.getChild("TagName");
      if (name && !n.node.parent.getChild("CloseTag")) {
        const t = text.slice(name.from, name.to);
        add(open.from, T.noClose(t), T.noCloseAbout(t));
      }
    } });
    if (!isPage(path)) continue;
    for (const { value, from, to } of addresses(tree, text)) {
      const at = value.trim() && resolvePath(path, value.trim());
      if (!at || isThere(at) || /[{$]/.test(value)) continue;
      const same = paths().find(p => p.toLowerCase() === at.toLowerCase()) ?? paths().find(p => p.split("/").at(-1).toLowerCase() === at.split("/").at(-1).toLowerCase()), better = same && relativePath(path, same);
      add(from, T.file(at), better ? T.mean(better) : T.fileAbout, better ? [{ label: T.use(better), from, to, insert: better }] : []);
    }
  }
  return found;
}

const place = (from, address) => {
  const at = resolvePath(from, address.trim());
  return at ? "codebude-file:" + encodeURIComponent(at).replace(/[()']/g, c => "%" + c.charCodeAt(0).toString(16)) : null;
};
const inStyle = (path, text) => text.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (all, q, to) => place(path, to) ? `url(${q}${place(path, to)}${q})` : all)
  .replace(/(@import\s+)(["'])([^"']+)\2/g, (all, before, q, to) => place(path, to) ? `${before}${q}${place(path, to)}${q}` : all);

/** A script as it runs: loops can be stopped, `location` is the page's, modules find each other. Lines stay where they are. */
export function prepareScript(path, text) {
  const tree = javascriptLanguage.parser.parse(text), edits = [];
  let isBroken = false, ownLocation = false;
  tree.iterate({ enter(n) {
    if (n.type.isError) isBroken = true;
    if (n.name === "VariableDefinition" && text.slice(n.from, n.to) === "location") ownLocation = true;
  } });
  if (isBroken) return text; // the browser says what is wrong
  const module = at => {
    const [value] = unquoted(text.slice(at.from, at.to));
    if (/^\.{0,2}\//.test(value)) edits.push([at.from, at.to, JSON.stringify("codebude/" + resolvePath(path, value))]);
  };
  tree.iterate({ enter(n) {
    const { node } = n;
    if (/^(While|For|Do)Statement$/.test(n.name)) {
      const body = n.name === "DoStatement" ? node.firstChild.nextSibling : node.lastChild;
      if (body.name === "Block") edits.push([body.from + 1, body.from + 1, "$codebude();"]);
      else edits.push([body.from, body.from, "{$codebude();"], [body.to, body.to, "}"]);
    } else if (/^(Import|Export)Declaration$|^DynamicImport$/.test(n.name)) {
      const from = node.getChild("String");
      if (from) module(from);
    } else if (!ownLocation && n.name === "VariableName" && text.slice(n.from, n.to) === "location") {
      if (node.parent.name !== "Property") edits.push([n.from, n.to, "$codebude.place"]);
    } else if (n.name === "MemberExpression" && /^(window|document|globalThis|self)\s*\.\s*location$/.test(text.slice(n.from, n.to))) {
      edits.push([n.from, n.to, "$codebude.place"]);
      return false;
    }
  } });
  return apply(text, edits);
}

/** `edits`: [from, to, insert] in the order in which they were found: outer loops first. */
function apply(text, edits) {
  let out = "", at = 0;
  for (const [from, to, insert] of edits.map((e, i) => [...e, i]).sort((a, b) => a[0] - b[0] || a[3] - b[3])) {
    out += text.slice(at, from) + insert;
    at = to;
  }
  return out + text.slice(at);
}

/** A page as it is written into the frame, in two parts: between them comes what modules need. */
export function preparePage(path, text) {
  const tree = htmlLanguage.parser.parse(text), edits = [];
  for (const { value, isLoaded, from, to } of addresses(tree, text)) {
    const at = isLoaded && place(path, value);
    if (!at) continue;
    const isQuoted = /["']/.test(text[from - 1]);
    edits.push([from, to, isQuoted ? at : `"${at}"`]);
  }
  let head = 0, usesModules = false;
  const scripts = [];
  tree.iterate({ enter(n) {
    if (n.name === "DoctypeDecl") head = Math.max(head, n.to);
    else if (n.name === "OpenTag" && /^<(html|head)\b/i.test(text.slice(n.from, n.to))) head = Math.max(head, n.to);
    else if (n.name === "Attribute") {
      const [, name, value] = /^([\w-]+)\s*=\s*([^]*)$/.exec(text.slice(n.from, n.to)) ?? [];
      if (/^style$/i.test(name ?? "")) edits.push([n.from, n.to, inStyle(path, text.slice(n.from, n.to))]);
      else if (/^srcset$/i.test(name ?? "")) edits.push([n.from, n.to, `srcset="${unquoted(value)[0].split(",").map(part => part.trim().replace(/^\S+/, a => place(path, a) ?? a)).join(", ")}"`]);
      else if (/^type$/i.test(name ?? "") && /module/i.test(value)) usesModules = true;
    } else if (n.name === "Script" && n.node.parent) {
      // as a file of its own, with as many empty lines before it: browsers count the lines of what is written into a page differently
      const tag = n.node.parent.getChild("OpenTag"), name = `${path}?script${scripts.length}`;
      scripts.push([name, "\n".repeat(text.slice(0, n.from).split("\n").length - 1) + prepareScript(path, text.slice(n.from, n.to))]);
      if (tag) edits.push([tag.to - 1, tag.to - 1, ` src="codebude-file:${encodeURIComponent(name)}"`]);
      edits.push([n.from, n.to, "\n".repeat(text.slice(n.from, n.to).split("\n").length - 1)]);
    }
    else if (n.name === "StyleSheet") edits.push([n.from, n.to, inStyle(path, text.slice(n.from, n.to))]);
    else return;
    if (n.name === "Script" || n.name === "StyleSheet") return false;
  } });
  return { html: [apply(text.slice(0, head), edits.filter(e => e[1] <= head)), apply(text.slice(head), edits.filter(e => e[0] >= head).map(([a, b, t]) => [a - head, b - head, t]))], usesModules, scripts };
}

const SANDBOX = "allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-pointer-lock allow-downloads";

const escaped = text => text.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const decoded = text => { try { return decodeURIComponent(text); } catch { return text; } };

/** The window around a page: its title, buttons, the address and a list of the pages. */
class BrowserBar {
  element = document.createElement("div"); #parts = {}; #address = "";

  /** `on`: travel(by), reload(), go(address), full(). */
  constructor(T, on) {
    this.element.className = "browser";
    const button = name => `<button type="button" class="icon-button" data-go="${name}" title="${T[name]}" aria-label="${T[name]}">${icon(name)}</button>`;
    this.element.innerHTML = `<div class="browser-tab"><span></span></div><form class="browser-bar">${button("back")}${button("forward")}${button("reload")}
      <span class="address"><input type="text" name="address" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" aria-label="${T.address}"><span class="pages" title="${T.pages}">${icon("fold")}<select aria-label="${T.pages}"></select></span></span>${button("full").replace(icon("full"), icon("stage-full"))}</form>`;
    const $ = selector => this.element.querySelector(selector);
    this.#parts = { title: $(".browser-tab span"), back: $("[data-go=back]"), forward: $("[data-go=forward]"), address: $("input"), pages: $(".pages"), select: $("select") };
    const { address, select } = this.#parts;
    this.#parts.back.onclick = () => on.travel(-1);
    this.#parts.forward.onclick = () => on.travel(1);
    $("[data-go=full]").onclick = () => on.full();
    $("[data-go=reload]").onclick = () => on.reload();
    $("form").onsubmit = e => {
      e.preventDefault();
      const to = address.value.trim();
      address.blur();
      if (to) on.go(to);
    };
    address.onfocus = () => address.select();
    address.onblur = () => { address.value = this.#address; };
    address.onkeydown = e => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      address.blur();
    };
    select.onchange = () => on.go("/" + select.value.split("/").map(encodeURIComponent).join("/"));
  }
  set title(text) { this.#parts.title.textContent = this.element.firstChild.title = text; }
  show({ page, search, hash }, pages, hasPast, hasFuture) {
    const { address, back, forward, select } = this.#parts;
    this.#address = `localhost/${page}${decoded(search)}${decoded(hash)}`;
    if (!address.matches(":focus")) address.value = this.#address;
    back.disabled = !hasPast;
    forward.disabled = !hasFuture;
    this.#parts.pages.hidden = pages.length < 2 && pages[0] === page;
    select.replaceChildren(...pages.map(p => new Option(p, p, false, p === page)));
    if (!pages.includes(page)) select.selectedIndex = -1;
  }
}

/** A page that is shown. Every run, every link and every refresh gets a frame of its own. */
class WebSession {
  paused = false; stack = []; state = "running";
  #box = document.createElement("div"); #frame = null; #files; #options; #stored; #page; #waiting = new Map(); #count = 0; #listener; #bar; #view = document.createElement("div");
  // where the user has been: { page, search, hash, state, shown }, `shown` is the frame of that page
  #past = []; #at = -1; #isGone = false;

  constructor(options, stored) {
    this.#options = options;
    this.#stored = stored;
    this.#box.className = options.isClear ? "web clear" : "web"; // clear: not a page on white, but a drawing on the stage
    this.#box.focus = () => this.#frame?.focus({ preventScroll: true });
    this.#view.className = "view";
    this.#bar = new BrowserBar(texts[this.#language], {
      travel: by => this.#travel(by),
      reload: () => {
        this.#options.onClear();
        this.#load();
      },
      go: text => this.#visit(text),
      full: () => this.#options.onFull(),
    });
    this.#box.append(...options.isBare ? [] : [this.#bar.element], this.#view);
    this.#listener = e => {
      if (e.data?.codebude && this.#frame && e.source === this.#frame.contentWindow) this.#receive(e.data);
    };
    addEventListener("message", this.#listener);
  }

  get page() { return this.#page; }

  /** `files`: Map of path to text or bytes. */
  show(files, page, search = "", hash = "") {
    this.#files = this.#options.prepare?.(files) ?? files;
    this.#go(page, search, hash);
    if (!this.#box.isConnected) this.#options.onScreen(this.#box, { width: 4, height: 3 });
  }

  /** Another page, as after a click on a link. */
  #go(page, search, hash, instead = false) {
    if (!isPage(page) && this.#files.has(page + (page && !page.endsWith("/") ? "/" : "") + "index.html")) page += (page && !page.endsWith("/") ? "/" : "") + "index.html";
    const now = this.#past[this.#at];
    // like in every browser, the same address again is no new step
    if (!now || !instead && (now.page !== page || now.search !== search || now.hash !== hash)) this.#past.splice(++this.#at);
    this.#past[this.#at] = { page, search, hash, state: null };
    this.#load();
  }
  /** What somebody has typed as an address. */
  #visit(text) {
    const url = URL.parse(/^[a-z]+:\/\//i.test(text) ? text : text.startsWith("/") ? "http://localhost" + text : /^localhost(\/|$)/i.test(text) ? "http://" + text : "http://localhost/" + text);
    if (!url || !/^https?:$/.test(url.protocol)) return this.#go(text.replace(/^\/+/, ""), "", "");
    if (url.hostname !== "localhost") return void open(url.href, "_blank", "noopener");
    this.#options.onClear();
    this.#go(decoded(url.pathname.slice(1)) || "index.html", url.search, url.hash);
  }
  #travel(by) {
    const to = this.#past[this.#at + by];
    if (!to) return;
    this.#at += by;
    if (to.shown !== this.#frame) {
      this.#options.onClear();
      return this.#load();
    }
    this.#page = to.page;
    this.#post("travel", { path: to.page, search: to.search, hash: to.hash, past: this.#history });
    this.#showPlace();
  }
  get #history() { return { length: this.#past.length, state: this.#past[this.#at].state }; }
  #showPlace() {
    this.#bar.show(this.#past[this.#at], [...this.#files.keys()].filter(isPage).sort((a, b) => (b === "index.html") - (a === "index.html") || a.localeCompare(b)), this.#at > 0, this.#at < this.#past.length - 1);
    if (!this.#options.isBare) this.#options.onPage(this.#page);
  }
  /** What there is to show if a page is missing. */
  #gonePage(page) {
    const T = texts[this.#language];
    return `<!doctype html><html lang="${this.#language}"><head><meta charset="utf-8"><title>${T.gone}</title><style>body { font: 16px/1.5 system-ui, sans-serif; color: #444; max-width: 30em; margin: 15vh auto; padding: 0 20px } h1 { font-size: 22px; color: #222 }</style></head><body><h1>${T.gone}</h1><p>${escaped(T.goneAbout).replace("§", () => `<b>${escaped(page)}</b>`)}</p></body></html>`;
  }

  /** Shows the page at the present place in a new frame. */
  #load() {
    const place = this.#past[this.#at], { page } = place;
    this.#page = page;
    this.#isGone = typeof this.#files.get(page) !== "string";
    if (this.#isGone) this.#options.onProblem({ kind: "warn", text: texts[this.#language].missing.replace("§", () => page) });
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", SANDBOX);
    frame.allow = "autoplay; fullscreen; gamepad";
    frame.title = page;
    if (this.#options.frame) frame.src = this.#options.frame;
    else frame.srcdoc = frameDocument;
    // the old page stays until the new one is there, so that nothing flickers
    this.#old?.remove();
    this.#old = this.#frame;
    this.#frame = place.shown = frame;
    if (this.#old) frame.className = "coming";
    this.#view.append(frame);
    this.#showPlace();
  }
  #old = null;
  get #language() { return this.#options.isGerman() ? "de" : "en"; }
  #post(order, data = {}) { this.#frame?.contentWindow?.postMessage({ codebude: order, ...data }, "*"); }

  #receive(m) {
    if (m.codebude === "hello") this.#frame.contentWindow.postMessage(`(${boot})()`, "*");
    else if (m.codebude === "ready") {
      const { page, search, hash } = this.#past[this.#at], files = [];
      for (const [path, content] of this.#files) {
        const data = typeof content !== "string" ? content : isScript(path) ? prepareScript(path, content) : /\.css$/i.test(path) ? inStyle(path, content) : content;
        files.push([path, { type: typeOf(path), data, isScript: isScript(path) || /\.json$/i.test(path) }]);
      }
      const T = texts[this.#language], { scripts, ...prepared } = preparePage(page, this.#isGone ? this.#gonePage(page) : this.#files.get(page));
      for (const [path, data] of scripts) files.push([path, { type: "text/javascript", data, isScript: false }]);
      this.#post("show", { page, search, hash, files, ...prepared, past: this.#history, stored: this.#stored, isStill: !!this.#options.isStill, texts: Object.fromEntries(Object.entries(T).filter(([, t]) => typeof t === "string")) });
      // a page that never finishes loading is still a page
      const frame = this.#frame;
      setTimeout(() => this.#arrived(frame), 1500);
    } else if (m.codebude === "shown") this.#arrived(this.#frame);
    else if (m.codebude === "print") {
      for (const line of Array.isArray(m.lines) ? m.lines.slice(0, 1001) : []) this.#options.onProblem({ ...line, kind: String(line.kind), text: String(line.text), file: typeof line.file === "string" ? line.file : null, line: Number(line.line) || 0 });
    } else if (m.codebude === "clear") this.#options.onClear();
    else if (m.codebude === "go") {
      this.#options.onClear();
      this.#go(String(m.path), String(m.search ?? ""), String(m.hash ?? ""), !!m.instead);
    } else if (m.codebude === "moved") {
      // another place without another page: #part, history.pushState
      if (m.isNew) this.#past.splice(++this.#at);
      this.#page = String(m.path);
      this.#past[this.#at] = { page: this.#page, search: String(m.search), hash: String(m.hash), state: m.state, shown: this.#frame };
      this.#showPlace();
    } else if (m.codebude === "travel") this.#travel(Math.trunc(Number(m.by)) || 0);
    else if (m.codebude === "title") this.#bar.title = String(m.title).slice(0, 200) || this.#page; else if (m.codebude === "store" && ["localStorage", "sessionStorage", "cookie"].includes(m.name)) this.#stored[m.name] = m.all;
    else if (m.codebude === "key") this.#options.onKey(m.key);
    else if (m.codebude === "answer") {
      this.#waiting.get(m.id)?.(m.result);
      this.#waiting.delete(m.id);
    }
  }
  #arrived(frame) {
    if (frame !== this.#frame) return;
    this.#options.onArrived?.();
    const hadFocus = this.#old && this.#box.getRootNode().activeElement === this.#old;
    this.#old?.remove();
    this.#old = null;
    frame.classList.remove("coming");
    if (hadFocus) frame.focus({ preventScroll: true });
  }

  /** The same page with files that have changed. */
  refresh(files) {
    this.#files = files = this.#options.prepare?.(files) ?? files;
    this.#options.onClear();
    // a page that was renamed or removed while it was shown
    if (!files.has(this.#page) && !this.#isGone) this.#past[this.#at] = { page: "index.html", search: "", hash: "", state: null };
    this.#load();
  }
  /** Runs a line of JavaScript in the page; the console gets the result. */
  evaluate(text) {
    const { text: ready, isAsync, isQuiet } = prepareTyped(text);
    this.#post("evaluate", { text: prepareScript("console.js", ready), isAsync, isQuiet });
  }
  #ask(order, data) {
    const id = ++this.#count;
    return new Promise(done => {
      this.#waiting.set(id, done);
      setTimeout(() => done(null), 1000);
      this.#post(order, { id, ...data });
    });
  }
  /** What is in a value of the console. */
  open(of) { return this.#ask("open", { of }); }
  /** Names for the completion in the console: of the value at `path`, or all. */
  names(path) {
    const declared = new Set();
    for (const [file, text] of this.#files) if (typeof text === "string" && (isScript(file) || file === this.#page)) for (const m of text.matchAll(/\b(?:let|const|var|class|function)\s+([\p{L}_$][\p{L}\p{N}_$]*)/gu)) declared.add(m[1]);
    return this.#ask("names", { path, declared: [...declared] });
  }
  /** What the page looks like, as a small picture (data:), or null. */
  picture(width) {
    const id = ++this.#count;
    return new Promise(done => {
      this.#waiting.set(id, result => done(typeof result === "string" && /^data:image\/jpeg;base64,/.test(result) ? result : null));
      setTimeout(() => done(null), 4000);
      this.#post("picture", { id, width });
    });
  }
  /** For comparing: { url (PNG), width, height } of the page, or of the canvas of a sketch after `frame` frames; null if there is none. */
  still(of) {
    const id = ++this.#count;
    return new Promise(done => {
      this.#waiting.set(id, done);
      setTimeout(() => done(null), 12000);
      this.#post("still", { id, ...of });
    });
  }
  stop() {
    if (this.state !== "running") return;
    this.state = "stopped";
    this.dispose();
    this.#options.onEnd("stopped");
  }
  dispose() {
    this.state = "stopped";
    removeEventListener("message", this.#listener);
    this.#box.remove();
    this.#frame = this.#old = null;
  }
  // what only Java programs have
  setBreakpoints() { return {}; }
  objects() { return { objects: [] }; }
  variables() { return []; }
  pause() { }
  resume() { }
  toggleDebug() { }
}

export class WebRunner {
  classes = []; #isGerman; #others; #stored = {};

  /** `others()`: the paths of all files of the project. */
  constructor({ isGerman, others }) {
    this.#isGerman = isGerman;
    this.#others = others;
  }
  async blocks() { return []; }
  resourcesFor() { return []; }
  async resource() { return null; }
  async complete() { return null; }
  async describe() { return null; }
  async usages() { return null; }
  async reference() { return []; }
  explain(text) { return explainWebError(text, this.#isGerman()); }

  /** A page is always shown, also with mistakes: that is what browsers do. */
  async compile(files) {
    const paths = this.#others(), all = new Set(paths), mains = Object.keys(files).filter(isPage).sort((a, b) => (b === "index.html") - (a === "index.html"));
    return { ok: true, files, mains, tests: [], classes: [], messages: check(files, p => all.has(p) || p in files || all.has(p.replace(/\/?$/, "/index.html")), () => paths, this.#isGerman()) };
  }
  /** Begins a project: what the pages of another one had stored is gone. */
  forget() { this.#stored = {}; }
  open(options) { return new WebSession({ ...options, isGerman: this.#isGerman }, this.#stored); }
  /** What the page looks like, from a run nobody sees, in which chance and time are always the same: { canvas, width, height } or null. */
  async capture(files, { address = null, frame = 1, width = 400, height = 300, isSketch = false } = {}) {
    const host = document.createElement("div");
    host.setAttribute("aria-hidden", "true");
    host.inert = true;
    // in the window, or browsers would not draw it
    host.style.cssText = "position: fixed; inset: 0 auto auto 0; opacity: 0; pointer-events: none; z-index: -1";
    document.body.append(host);
    let arrived;
    const shown = new Promise(done => { arrived = done; }), none = () => { };
    const session = new WebSession({ frame: address, isGerman: this.#isGerman, isBare: true, isStill: true, onScreen: box => host.append(box), onPage: none, onProblem: none, onClear: none, onKey: none, onFull: none, onEnd: none, onArrived: arrived }, {});
    try {
      session.show(files, "index.html");
      host.querySelector("iframe").style.cssText = `width: ${width}px; height: ${height}px; border: 0`;
      await shown;
      const found = await session.still({ frame, isSketch });
      if (typeof found?.url !== "string" || !found.url.startsWith("data:image/png;base64,")) return null;
      const image = new Image(), canvas = document.createElement("canvas");
      image.src = found.url;
      await image.decode();
      Object.assign(canvas, { width: image.naturalWidth, height: image.naturalHeight });
      canvas.getContext("2d").drawImage(image, 0, 0);
      return { canvas, width: Math.min(4000, Number(found.width)) || canvas.width, height: Math.min(4000, Number(found.height)) || canvas.height };
    } finally {
      session.dispose();
      host.remove();
    }
  }
}

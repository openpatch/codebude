// The console of websites and of SQL, as in the tools of a browser: values can be opened, tables are tables, every message knows its line,
// and JavaScript or SQL can be typed. The values stay in the page (web-boot.js); here is only what they look like.
import { autocompletion, acceptCompletion, closeBrackets, closeBracketsKeymap, completionKeymap, completionStatus } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, insertNewlineAndIndent } from "@codemirror/commands";
import { javascript, javascriptLanguage } from "@codemirror/lang-javascript";
import { bracketMatching } from "@codemirror/language";
import { EditorState, Prec } from "@codemirror/state";
import { EditorView, keymap, placeholder } from "@codemirror/view";
import { colouring, sqlLanguage } from "./editor.js";
import { icon } from "./icons.js";

const MOST = 1000, STYLES = ["color", "background-color", "font-weight", "font-style", "font-size", "text-decoration-line", "padding", "border-radius"];
/** What was typed before, for the arrow keys; also after another start. */
const typedIn = { js: [], sql: [] };

const make = (name, className, ...content) => {
  const node = document.createElement(name);
  if (className) node.className = className;
  node.append(...content);
  return node;
};
/** Only for those who copy or read the text: a row ends by itself. */
const newLine = () => make("span", "gap", "\n");
/** The short form of a value, coloured like code. */
function coloured(text) {
  const box = make("span", "value");
  let at = 0;
  for (const m of text.matchAll(/("(?:[^"\\]|\\.)*")|(?<![\w$.])(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?n?)(?![\w$])|\b(null|NULL|undefined|true|false|NaN|Infinity)\b|([\p{L}_$][\p{L}\p{N}_$]*)(?=: )/gu)) {
    box.append(text.slice(at, m.index), make("span", m[1] ? "string" : m[2] ? "number" : m[3] ? "word" : "key", m[0]));
    at = m.index + m[0].length;
  }
  box.append(text.slice(at));
  return box;
}

/** Whether brackets or a text are still open: then Enter makes a new line. */
function isUnfinished(text) {
  let isOpen = false;
  javascriptLanguage.parser.parse(text).iterate({ enter(n) {
    if (n.type.isError && n.from === n.to && !text.slice(n.from).trim() && /^(Block|ClassBody|ObjectExpression|ArrayExpression|ArgList|ParamList|ParenthesizedExpression|TemplateString|SwitchBody|MemberExpression|CallExpression|ObjectPattern|ArrayPattern)$/.test(n.node.parent?.name)) isOpen = true;
  } });
  return isOpen;
}

/** The same for SQL: a text or a bracket that is open. */
function isUnfinishedSql(text) {
  const plain = text.replace(/--[^\n]*/g, "").replace(/'(?:[^']|'')*'/g, "");
  return plain.includes("'") || plain.split("(").length > plain.split(")").length;
}

export class LiveConsole {
  element = make("div", "live-console"); #rows = make("div", "rows"); #into = this.#rows; #last = null; #count = 0; #options; #prompt = null; #editor = null; #typed; #at = 0; #draft = "";

  /**
   * `language`: "js" or "sql", with `schema()` for its completion; `T`: texts; `place(file, line)`: an element that leads there; `explain(text)`: words for beginners, or null; `root`: the shadow root;
   * `evaluate(text)`, `names(path)`, `open(id)`: ask the page; `onRun()`: Ctrl+Enter. Without `evaluate` nothing can be typed.
   */
  constructor(options) {
    this.#options = options;
    this.#typed = typedIn[options.language];
    this.#at = this.#typed.length;
    this.element.append(this.#rows);
    if (options.evaluate) this.#makePrompt();
  }

  // ---- what is printed

  add(line) {
    const { kind, text } = line;
    if (kind === "end") return void (this.#into = this.#into.parentNode?.closest(".inside") ?? this.#rows);
    if (kind === "clear") return this.clear();
    const key = kind + "\n" + text + "\n" + line.file + "\n" + line.line, last = this.#last;
    // the same again and again is one line with a number; opened values may differ
    if (last && last.key === key && !line.parts?.some(p => p.id) && !["table", "group", "typed", "result"].includes(kind)) {
      last.row.dataset.times = ++last.times;
      return;
    }
    const row = make("div", `row ${kind}`);
    if (line.file) row.append(this.#options.place(line.file, line.line), " ");
    if (kind === "table") row.append(this.#table(line));
    else row.append(...this.#parts(line.parts ?? [{ raw: text }]));
    row.append(newLine());
    if (kind === "err") {
      const words = line.words ?? this.#options.explain(text);
      if (words) row.append(make("div", "words", words, newLine()));
    }
    this.#append(row);
    this.#last = { key, row, times: 1 };
    if (kind === "group") {
      const inside = make("div", "inside"), arrow = make("button", "arrow", icon_("fold"));
      inside.hidden = !!line.isFolded;
      arrow.type = "button";
      arrow.ariaExpanded = String(!line.isFolded);
      arrow.ariaLabel = text;
      row.onclick = e => {
        if (e.target.closest(".place, .tree") && !arrow.contains(e.target)) return;
        inside.hidden = !inside.hidden;
        arrow.ariaExpanded = String(!inside.hidden);
      };
      row.prepend(arrow);
      this.#into.append(inside);
      this.#into = inside;
      this.#last = null;
    }
  }
  #append(row) {
    const scroller = this.#scroller(), isAtEnd = !scroller || scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 40;
    this.#into.append(row);
    if (++this.#count > MOST) {
      const first = this.#rows.firstChild;
      if (first !== this.#into && !first.contains(this.#into)) first.remove();
    }
    // whoever reads further up stays there
    if (isAtEnd && scroller && !this.#isWaiting) {
      this.#isWaiting = true;
      requestAnimationFrame(() => {
        this.#isWaiting = false;
        scroller.scrollTop = scroller.scrollHeight;
      });
    }
  }
  #isWaiting = false;
  #scroller() {
    let box = this.element.parentElement;
    while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
    return box;
  }
  #parts(parts) {
    const out = [];
    let style = null;
    for (const part of parts) {
      if (part.style !== undefined) {
        style = part.style;
        continue;
      }
      if (out.length && !part.joined) out.push(" ");
      const node = part.raw !== undefined ? make("span", "text", part.raw) : part.id ? this.#tree(part) : coloured(part.text);
      if (style) {
        // only looks, nothing that loads or covers something
        const wanted = make("i");
        wanted.style.cssText = style;
        for (const name of STYLES) node.style.setProperty(name, wanted.style.getPropertyValue(name));
      }
      out.push(node);
    }
    return out;
  }
  /** A value that can be opened; what is in it is asked for then. */
  #tree({ text, id }) {
    const box = make("span", "tree"), arrow = make("button", "arrow", icon_("fold")), inside = make("div", "inside");
    arrow.type = "button";
    arrow.ariaExpanded = "false";
    arrow.ariaLabel = text;
    inside.hidden = true;
    let isAsked = false;
    const head = make("span", "head", arrow, coloured(text));
    head.onclick = async e => {
      e.stopPropagation();
      if (getSelection()?.toString() && !arrow.contains(e.target)) return;
      inside.hidden = !inside.hidden;
      arrow.ariaExpanded = String(!inside.hidden);
      if (isAsked) return;
      isAsked = true;
      const entries = await this.#options.open(id);
      inside.replaceChildren(...(entries ?? [["", { raw: this.#options.T.gone }]]).map(([name, part]) => make("div", "entry", ...name === "" ? [] : [make("span", "key", name), ": "], ...this.#parts([part]))));
      if (!inside.childNodes.length) inside.append(make("div", "entry", this.#options.T.empty));
    };
    box.append(head, inside);
    return box;
  }
  #table({ head, rows, numbers = [] }) {
    const table = make("table"), cell = (name, part) => make(name, "", ...part ? this.#parts([part]) : []);
    table.append(make("thead", "", make("tr", "", ...head.map(h => cell("th", { raw: h })))), make("tbody", "", ...rows.map(([name, ...cells]) => make("tr", "", cell("th", { raw: name }), ...cells.map(c => cell("td", c))))));
    const box = make("div", "table", table);
    for (const tr of table.rows) for (const [i, is] of numbers.entries()) if (is) tr.cells[i].className = "right";
    // the end of a row for those who copy or read only the text
    for (const tr of table.rows) for (const td of [...tr.cells].slice(1)) td.prepend(make("span", "gap", "\t"));
    for (const tr of [...table.rows].slice(1)) tr.cells[0].prepend(make("span", "gap", "\n"));
    return box;
  }
  get text() { return this.#rows.textContent; }
  clear() {
    this.#rows.replaceChildren();
    this.#into = this.#rows;
    this.#last = null;
    this.#count = 0;
  }

  // ---- what is typed

  #makePrompt() {
    const { T, root, language } = this.#options, isSql = language === "sql", box = make("div", "prompt"), mark = make("span", "mark"), clear = make("button", "icon-button", icon_("remove"));
    clear.type = "button";
    clear.title = clear.ariaLabel = T.clear;
    clear.onclick = () => {
      this.clear();
      this.focus();
    };
    const line = make("div", "line");
    box.append(mark, line, clear);
    const go = by => view => {
      if (completionStatus(view.state) || view.state.doc.lines > 1 && this.#at === this.#typed.length) return false;
      const to = this.#at + by;
      if (to < 0 || to > this.#typed.length) return true;
      if (this.#at === this.#typed.length) this.#draft = view.state.doc.toString();
      this.#at = to;
      const text = to === this.#typed.length ? this.#draft : this.#typed[to];
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, selection: { anchor: text.length } });
      return true;
    };
    const names = async context => {
      const before = context.matchBefore(/(?:[\p{L}_$][\p{L}\p{N}_$]*\s*\.\s*)*[\p{L}\p{N}_$]*$/u), text = before?.text ?? "", dot = text.lastIndexOf(".");
      if (!text && !context.explicit || /^\d/.test(text) || /["'`]/.test(context.state.sliceDoc(before.from - 1, before.from))) return null;
      const path = dot < 0 ? "" : text.slice(0, dot).replace(/\s/g, ""), found = await this.#options.names(path);
      if (!found?.length || context.aborted) return null;
      return { from: before.from + dot + 1, validFor: /^[\p{L}\p{N}_$]*$/u, options: found.map(([label, type, rank]) => ({ label, type, boost: rank })) };
    };
    this.#editor = new EditorView({
      parent: line, root,
      state: EditorState.create({ extensions: [
        Prec.highest(keymap.of([
          { key: "Mod-Enter", run: () => { this.#options.onRun(); return true; } },
          { key: "Enter", run: view => {
            if (acceptCompletion(view)) return true;
            const text = view.state.doc.toString();
            if (!text.trim()) return true;
            const at = view.state.selection.main.head, isInside = /[{([]/.test(text[at - 1] ?? "") && /[\])}]/.test(text[at] ?? "") && text[at - 1] !== "(";
            if (isInside || (isSql ? isUnfinishedSql(text) : isUnfinished(text))) return insertNewlineAndIndent(view);
            this.#send(text);
            return true;
          }, shift: insertNewlineAndIndent },
          { key: "Tab", run: acceptCompletion },
          { key: "ArrowUp", run: go(-1) }, { key: "ArrowDown", run: go(1) },
          { key: "Mod-l", run: () => { this.clear(); return true; } },
        ])),
        history(), isSql ? sqlLanguage(this.#options.schema) : javascript(), colouring, bracketMatching(), closeBrackets(), EditorView.lineWrapping, placeholder(T.asks), EditorView.contentAttributes.of({ "aria-label": T.asks }),
        autocompletion({ ...isSql ? {} : { override: [names] }, icons: false }), keymap.of([...closeBracketsKeymap, ...completionKeymap, ...historyKeymap, ...defaultKeymap]),
      ] }),
    });
    // a click beside the text also begins to type
    this.element.onclick = e => { if (!e.target.closest("button, .tree, .row") && !getSelection()?.toString()) this.focus(); };
    this.#prompt = box;
    this.element.append(box);
  }
  #send(text) {
    if (this.#typed.at(-1) !== text) this.#typed.push(text);
    if (this.#typed.length > 100) this.#typed.shift();
    this.#at = this.#typed.length;
    this.#draft = "";
    this.#editor.dispatch({ changes: { from: 0, to: this.#editor.state.doc.length, insert: "" } });
    this.#into = this.#rows;
    const row = make("div", "row typed", make("span", "text", text), newLine());
    this.#append(row);
    this.#last = null;
    this.#prompt.scrollIntoView({ block: "nearest" });
    this.#options.evaluate(text);
  }
  focus() { this.#editor?.focus(); }
  /** The page is gone: what was printed stays. */
  end() {
    this.#prompt?.remove();
    this.#editor?.destroy();
    this.#prompt = this.#editor = null;
  }
}
function icon_(name) {
  const box = document.createElement("span");
  box.innerHTML = icon(name);
  return box.firstChild;
}

/** What is typed runs like in the tools of a browser: `let` and `const` stay for the next line, `await` works, `{ a: 1 }` is an object. */
export function prepareTyped(text) {
  const parse = t => javascriptLanguage.parser.parse(t), isRight = tree => {
    let isFine = true;
    tree.iterate({ enter(n) { if (n.type.isError) isFine = false; } });
    return isFine;
  };
  text = text.trim();
  const plain = text.replace(/;$/, "");
  if (text.startsWith("{") && isRight(parse(`(${plain})`))) return { text: `(${plain})` };
  const tree = parse(text), edits = [];
  // `undefined` after a declaration or console.log() only confuses
  const end = tree.topNode.lastChild, isQuiet = end?.name !== "ExpressionStatement" || /^console\s*\./.test(text.slice(end.from));
  let isAsync = false;
  tree.iterate({ enter(n) {
    if (/^(Function|Arrow|Method)/.test(n.name)) return false;
    if (n.name === "AwaitExpression") isAsync = true;
  } });
  for (let n = tree.topNode.firstChild; n; n = n.nextSibling) {
    const isLast = !n.nextSibling;
    if (n.name === "VariableDeclaration") {
      const word = n.firstChild, isPattern = /Pattern/.test(word.nextSibling?.name);
      // in an async function `var` would end with it: without the word, the name belongs to the page
      if (isAsync) edits.push([word.from, word.to, isPattern ? "(" : ""], ...isPattern ? [[n.to - (text[n.to - 1] === ";" ? 1 : 0), n.to, ");"]] : []);
      else if (word.name !== "var") edits.push([word.from, word.to, "var"]);
    } else if (n.name === "ClassDeclaration") {
      const name = n.getChild("VariableDefinition");
      if (name) edits.push([n.from, n.from, `${isAsync ? "" : "var "}${text.slice(name.from, name.to)} = `], [n.to, n.to, ";"]);
    } else if (isAsync && isLast && n.name === "ExpressionStatement") edits.push([n.from, n.from, "return "]);
  }
  let out = "", at = 0;
  for (const [from, to, insert] of edits) {
    out += text.slice(at, from) + insert;
    at = to;
  }
  out += text.slice(at);
  return { text: isAsync ? `(async () => { ${out}\n})()` : out, isAsync, isQuiet };
}

// The code editor: CodeMirror with Java, breakpoints, errors, and the line where the program is paused.
import { basicSetup } from "codemirror";
import { startCompletion } from "@codemirror/autocomplete";
import { redo, undo, undoDepth, redoDepth } from "@codemirror/commands";
import { html } from "@codemirror/lang-html";
import { java } from "@codemirror/lang-java";
import { css, cssLanguage } from "@codemirror/lang-css";
import { javascript, javascriptLanguage, scopeCompletionSource } from "@codemirror/lang-javascript";
import { python } from "@codemirror/lang-python";
import { SQLite, keywordCompletionSource, schemaCompletionSource, sql } from "@codemirror/lang-sql";
import { HighlightStyle, indentUnit, syntaxHighlighting } from "@codemirror/language";
import { setDiagnostics } from "@codemirror/lint";
import { Compartment, EditorState, Prec, RangeSet, StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, GutterMarker, gutter, hoverTooltip, keymap } from "@codemirror/view";
import { openSearchPanel } from "@codemirror/search";
import { tags } from "@lezer/highlight";
import { comments, followComments, placeComments, writeComment } from "./comments.js";
import { plainCompletion } from "./complete.js";
import { webPathCompletion } from "./paths.js";
import { assemblerLanguage } from "./assembler-language.js";
import { openscadLanguage } from "./openscad-language.js";
import { typstLanguage } from "./typst-language.js";

const colours = HighlightStyle.define([
  { tag: [tags.keyword, tags.modifier, tags.self, tags.null, tags.bool], color: "var(--keyword)" },
  { tag: [tags.string, tags.character], color: "var(--string)" },
  { tag: tags.number, color: "var(--number)" },
  { tag: [tags.typeName, tags.className, tags.annotation, tags.meta], color: "var(--type)" },
  { tag: [tags.lineComment, tags.blockComment], color: "var(--comment)", fontStyle: "italic" },
]);

const source = autocomplete => {
  const all = [{ autocomplete }]; // the same function each time, else completion never settles
  return EditorState.languageData.of(() => all);
};
/** SQL with completion; `schema()`: { table: [columns] }. Also for the console. */
export const sqlLanguage = schema => [sql({ dialect: SQLite }), source(keywordCompletionSource(SQLite, true)), source(context => schemaCompletionSource({ dialect: SQLite, schema: schema() })(context))];
/** JavaScript in the console looks the same. */
export const colouring = syntaxHighlighting(colours);
const webColours = [
  syntaxHighlighting(HighlightStyle.define([{ tag: tags.tagName, color: "var(--keyword)" }, { tag: tags.attributeName, color: "var(--type)" }, { tag: tags.attributeValue, color: "var(--string)" }, { tag: [tags.documentMeta, tags.processingInstruction], color: "var(--comment)" }])),
  syntaxHighlighting(HighlightStyle.define([{ tag: tags.propertyName, color: "var(--type)" }, { tag: [tags.color, tags.unit], color: "var(--number)" }], { scope: cssLanguage })),
];
/** The names a script in a page knows: document, addEventListener, Math … */
const browserNames = javascriptLanguage.data.of({ autocomplete: scopeCompletionSource(globalThis) });
const webLanguage = path => /\.html?$/i.test(path) ? [html(), browserNames, webColours] : /\.css$/i.test(path) ? [css(), webColours] : /\.m?js$/i.test(path) ? [javascript(), browserNames] : null;

const openscadColours = syntaxHighlighting(HighlightStyle.define([{ tag: [tags.function(tags.variableName), tags.propertyName], color: "var(--type)" }], { scope: openscadLanguage }));
const assemblerColours = syntaxHighlighting(HighlightStyle.define([{ tag: tags.labelName, color: "var(--type)", fontWeight: "bold" }], { scope: assemblerLanguage }));
const typstColours = syntaxHighlighting(HighlightStyle.define([
  { tag: tags.heading, color: "var(--keyword)", fontWeight: "bold" }, { tag: tags.strong, fontWeight: "bold" }, { tag: tags.emphasis, fontStyle: "italic" }, { tag: [tags.function(tags.variableName), tags.labelName], color: "var(--type)" }, { tag: tags.propertyName, color: "var(--number)" },
], { scope: typstLanguage }));
const pythonColours = syntaxHighlighting(HighlightStyle.define([{ tag: [tags.function(tags.definition(tags.variableName)), tags.definition(tags.className)], color: "var(--type)" }]));

const breakpoint = new class extends GutterMarker {
  toDOM() {
    const dot = document.createElement("div");
    dot.className = "breakpoint";
    return dot;
  }
}();
const setBreakpoints = StateEffect.define();
/** Breakpoints move with their lines when text is inserted above them. */
const breakpoints = StateField.define({
  create: () => RangeSet.empty,
  update(set, change) {
    set = set.map(change.changes);
    for (const e of change.effects) {
      if (e.is(setBreakpoints)) {
        const doc = change.state.doc, starts = [...new Set(e.value)].filter(n => n >= 1 && n <= doc.lines).sort((a, b) => a - b).map(n => doc.line(n).from);
        set = RangeSet.of(starts.map(at => breakpoint.range(at)));
      }
    }
    return set;
  },
});
const linesOf = state => {
  const lines = new Set();
  for (const at = state.field(breakpoints).iter(); at.value; at.next()) lines.add(state.doc.lineAt(at.from).number);
  return [...lines];
};

const setHere = StateEffect.define();
const here = StateField.define({
  create: () => Decoration.none,
  update(set, change) {
    set = set.map(change.changes);
    for (const e of change.effects) {
      if (e.is(setHere)) set = e.value === null ? Decoration.none : Decoration.set([Decoration.line({ class: "here" }).range(change.state.doc.line(Math.min(e.value, change.state.doc.lines)).from)]);
    }
    return set;
  },
  provide: field => EditorView.decorations.from(field),
});

/** Two quotes typed as one: offer paths at once, before the first letter. */
const completeInEmptyStrings = EditorView.updateListener.of(u => {
  if (!u.docChanged || !u.transactions.some(t => t.isUserEvent("input.type"))) return;
  const at = u.state.selection.main.head;
  if (u.state.sliceDoc(at - 5, at) === " url(") setTimeout(() => startCompletion(u.view));
  if (u.state.sliceDoc(at - 1, at + 1) === '""' && u.state.sliceDoc(at - 2, at - 1) !== '"') setTimeout(() => startCompletion(u.view));
});

/** `complete`: a completion source for Java; `isLocked(path)`: a file that cannot be changed; `onChange()`: the text; `onBreakpoints()`; `onRun()`: Ctrl+Enter; `onQuickOpen()`: Ctrl+P; `onGotoLine()`: Ctrl+G; `onSearchFiles()`: Ctrl+Shift+F. */
export class Editor {
  #states = new Map(); #view; #current = null; #readOnly = new Compartment(); #locked = false; #options; #comments = []; #strip = new Compartment(); #canComment = false; #canTick = false; #vim = new Compartment(); #vimOn = false; #vimExtension = null;

  constructor(parent, root, options) {
    this.#options = options;
    this.#view = new EditorView({ parent, root, state: EditorState.create() });
  }

  #create(text, path) {
    const isJava = /\.java$/i.test(path), isPython = /\.py$/i.test(path), isAssembler = /\.asm$/i.test(path), step = isAssembler ? "        " : isPython ? "    " : "  ", help = () => this.#help();
    return EditorState.create({
      doc: text,
      extensions: [
        breakpoints, here, this.#strip.of(this.#commenting()), this.#vim.of(this.#vimOn ? this.#vimExtension : []),
        isJava || (isPython || isAssembler) && this.#options.canPause?.() ? gutter({
          class: "cm-breakpoints",
          markers: view => view.state.field(breakpoints),
          renderEmptyElements: true,
          initialSpacer: () => breakpoint,
          domEventHandlers: {
            mousedown: (view, block) => {
              this.toggleBreakpoint(view.state.doc.lineAt(block.from).number);
              return true;
            },
          },
        }) : [],
        Prec.highest(keymap.of([
          { key: "Mod-Enter", run: () => { this.#options.onRun(); return true; } },
          { key: "F2", run: view => { this.#options.onRename?.(view.state.selection.main.head); return true; } },
          { key: "F9", run: view => { if ((isJava || isPython || isAssembler) && this.#options.canPause?.()) this.toggleBreakpoint(view.state.doc.lineAt(view.state.selection.main.head).number); return true; } },
          { key: "Mod-p", run: () => { this.#options.onQuickOpen?.(); return true; } },
          { key: "Mod-g", run: () => { this.#options.onGotoLine?.(); return true; } },
          { key: "Mod-Shift-f", run: () => { this.#options.onSearchFiles?.(); return true; } },
        ])),
        basicSetup, indentUnit.of(step), EditorState.tabSize.of(step.length),
        // Tab indents; after Escape it moves the focus, as CodeMirror does everywhere
        keymap.of([{
          key: "Tab",
          run: view => {
            view.dispatch(view.state.replaceSelection(step), { scrollIntoView: true, userEvent: "input" });
            return true;
          },
        }]),
        isJava ? [
          java(), EditorState.languageData.of(() => this.#options.complete.map(autocomplete => ({ autocomplete }))), completeInEmptyStrings,
          help(),
        ] : webLanguage(path) ? [
          webLanguage(path), completeInEmptyStrings, source(webPathCompletion(() => this.#options.webPaths?.())), source(plainCompletion({ ask: this.#options.ask })), /\.html?$/i.test(path) ? EditorView.lineWrapping : [],
        ] : isPython ? [
          python(), pythonColours, completeInEmptyStrings, source(this.#options.complete[0]), source(plainCompletion(this.#options)), help(),
        ] : isAssembler ? [
          assemblerLanguage, assemblerColours, source(plainCompletion({ ask: this.#options.ask })), help(),
        ] : /\.sql$/i.test(path) ? [
          sqlLanguage(() => this.#options.schema()),
        ] : /\.typ$/i.test(path) ? [
          typstLanguage, typstColours, completeInEmptyStrings, source(webPathCompletion(() => this.#options.webPaths?.())), source(plainCompletion({ ask: this.#options.ask })), EditorView.lineWrapping,
        ] : /\.scad$/i.test(path) ? [
          openscadLanguage, openscadColours, completeInEmptyStrings, source(webPathCompletion(() => this.#options.webPaths?.())), source(plainCompletion({ ask: this.#options.ask })),
        ] : EditorView.lineWrapping,
        syntaxHighlighting(colours),
        this.#readOnly.of(EditorState.readOnly.of(this.#isLocked(path))),
        EditorView.contentAttributes.of({ "aria-label": this.#options.label }),
        EditorView.updateListener.of(u => { if (u.docChanged) this.#options.onChange(); }),
      ],
    });
  }

  /** Descriptions at the mouse, and Ctrl+click. */
  #help() {
    return [
      hoverTooltip(async (view, position) => {
        const found = await this.#options.onHover?.(position);
        return found && { pos: found.from, end: found.to, above: true, create: () => ({ dom: found.dom }) };
      }, { hoverTime: 500 }),
      Prec.highest(EditorView.domEventHandlers({
        mousedown: (event, view) => {
          if (event.button !== 0 || !(event.ctrlKey || event.metaKey) || event.altKey) return false;
          const position = view.posAtCoords(event);
          if (position === null) return false;
          event.preventDefault();
          this.#options.onFollow?.(position);
          return true;
        },
      })),
    ];
  }

  #isLocked(path) { return this.#locked || !!this.#options.isLocked?.(path); }

  #keep() { if (this.#current !== null) this.#states.set(this.#current, this.#view.state); }

  #state(path) { return path === this.#current ? this.#view.state : this.#states.get(path); }

  #change(path, spec) {
    if (path === this.#current) this.#view.dispatch(spec);
    else if (this.#states.has(path)) this.#states.set(path, spec.state ?? this.#states.get(path).update(spec).state);
  }

  /** Replaces all files. */
  open(files) {
    this.#states = new Map(Object.entries(files).map(([path, text]) => [path, this.#create(text, path)]));
    this.#current = null;
    for (const path in files) this.#placeComments(path);
  }

  add(path, text) {
    this.#states.set(path, this.#create(text, path));
    this.#placeComments(path);
  }

  // ---- comments on lines, see comments.js
  #commenting() {
    return !this.#canComment && !this.#comments.length ? [] : comments({
      canWrite: () => this.#canComment, canTick: () => this.#canTick, onTick: comment => {
        this.followComments();
        this.#tell(this.#comments.map(c => c === comment ? { ...c, isDone: true } : c));
        this.focus();
      }, file: () => this.#current, words: this.#options.words,
      onSave: (comment, text) => {
        this.followComments();
        // a new object, so that the box is drawn again
        const next = { ...comment, text };
        this.#tell(this.#comments.includes(comment) ? this.#comments.map(c => c === comment ? next : c) : [...this.#comments, next]);
      },
      onRemove: comment => this.#tell(this.#comments.filter(c => c !== comment)),
    });
  }
  #tell(list) {
    this.setComments(list, this.#canComment, this.#canTick);
    this.#options.onComments(list);
  }
  /** `changes`: of the text, in the same step, so that nobody sees the comments elsewhere in between. */
  #placeComments(path, changes) {
    const mine = this.#comments.filter(c => (c.now?.file ?? c.file) === path && !(c.isDone && this.#canTick));
    if (this.#canComment || this.#comments.length) this.#change(path, { changes, effects: placeComments(mine) });
    else if (changes) this.#change(path, { changes });
  }
  /** [{ file, line, code, text }]; `canComment`: they can be written here; `canTick`: or be done, and those are not shown. */
  setComments(list, canComment, canTick) {
    const had = this.#canComment || this.#comments.length > 0, has = canComment || list.length > 0, isOther = had !== has || canComment !== this.#canComment || canTick !== this.#canTick;
    this.followComments();
    this.#comments = list;
    this.#canComment = canComment;
    this.#canTick = canTick;
    for (const path of this.#states.keys()) {
      if (isOther) this.#change(path, { effects: this.#strip.reconfigure(this.#commenting()) });
      this.#placeComments(path);
    }
  }
  /** Each comment learns where it is by now: `now`. */
  followComments() {
    this.#keep();
    if (this.#comments.length) for (const [path, state] of this.#states) followComments(state, path);
  }
  /** Opens a box for a comment on the line with the cursor, or on this one. */
  comment(line = null) {
    if (this.#current === null || !this.#canComment) return;
    const { doc, selection } = this.#view.state;
    writeComment(this.#view, this.#current, line ? doc.line(line).from : selection.main.head);
  }

  remove(path) {
    this.#states.delete(path);
    if (path === this.#current) this.#current = null;
  }

  rename(from, to) {
    this.#keep();
    // the files stay in their order
    this.#states = new Map([...this.#states].map(([path, state]) => [path === from ? to : path, state]));
    if (this.#current === from) this.#current = to;
  }

  show(path) {
    if (path === this.#current) return;
    this.#keep();
    this.#current = path;
    this.#view.setState(this.#states.get(path));
    this.#change(path, { effects: this.#readOnly.reconfigure(EditorState.readOnly.of(this.#isLocked(path))) });
  }

  get files() {
    this.#keep();
    return Object.fromEntries([...this.#states].map(([path, state]) => [path, state.doc.toString()]));
  }

  setText(path, text) {
    const state = this.#state(path);
    if (!state) this.add(path, text);
    else if (state.doc.toString() !== text) {
      this.followComments();
      this.#placeComments(path, { from: 0, to: state.doc.length, insert: text });
    }
  }

  /** Replaces a part of a file. */
  replace(path, from, to, insert) { this.#change(path, { changes: { from, to, insert }, userEvent: "input" }); }

  /** Writes a text where the cursor is; a text between quotes there is replaced. */
  insertText(text) {
    const { main } = this.#view.state.selection, line = this.#view.state.doc.lineAt(main.head);
    let { from, to } = main;
    if (from === to && text.startsWith('"')) for (const m of line.text.matchAll(/"(?:\\.|[^"\\])*"/g)) if (line.from + m.index < from && from < line.from + m.index + m[0].length) [from, to] = [line.from + m.index, line.from + m.index + m[0].length];
    this.#view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length }, userEvent: "input" });
    this.focus();
  }
  /** Several changes as one step; their positions are those before the change. */
  edit(path, changes) { this.#change(path, { changes, userEvent: "input" }); }
  /** "undo" or "redo" in a file that need not be the one shown. */
  step(path, name) {
    const state = this.#state(path);
    if (state) ({ undo, redo })[name]({ state, dispatch: change => this.#change(path, change) });
  }

  /** Inserts an import where it belongs (Java). */
  addImport(path, line) {
    const text = this.#state(path).doc.toString();
    const imports = [...text.matchAll(/^import .*;[ \t]*$/gm)], pkg = /^\s*package\s+[\w.]+\s*;[ \t]*$/m.exec(text);
    if (imports.some(m => m[0].trim() === line)) return;
    const last = imports.at(-1) ?? pkg;
    this.#change(path, { changes: last ? { from: last.index + last[0].length, insert: (imports.length ? "\n" : "\n\n") + line } : { from: 0, insert: line + "\n\n" } });
  }

  command(name) {
    this.focus();
    ({ undo, redo, find: openSearchPanel })[name](this.#view);
  }

  /** Enables or disables Vim key bindings. `extension`: the vim extension, from vim.js. */
  setVim(on, extension) {
    this.#keep(); // save the current view's state before updating all states
    this.#vimOn = on;
    this.#vimExtension = extension ?? null;
    const value = on && extension ? extension : [];
    for (const [path, state] of this.#states) {
      const next = state.update({ effects: this.#vim.reconfigure(value) }).state;
      this.#states.set(path, next);
    }
    if (this.#current !== null) this.#view.setState(this.#states.get(this.#current));
  }

  /** The number of lines in the current file. */
  get lineCount() { return this.#view.state.doc.lines; }

  /** How many undo and redo steps are possible in the current file. */
  get historyDepth() { return { undo: undoDepth(this.#view.state), redo: redoDepth(this.#view.state) }; }

  // ---- for the menu at a right click
  /** What is at a position: { name, from, selected, line }. A click beside the selection moves the cursor there first. */
  choose(position) {
    const { state } = this.#view, { main } = state.selection;
    if (main.empty || position < main.from || position > main.to) this.#view.dispatch({ selection: { anchor: position } });
    const word = state.wordAt(position), now = this.#view.state.selection.main;
    return { name: word ? state.sliceDoc(word.from, word.to) : "", from: word?.from ?? position, selected: state.sliceDoc(now.from, now.to), line: state.doc.lineAt(position).number };
  }
  type(text) {
    this.#view.dispatch(this.#view.state.replaceSelection(text), { scrollIntoView: true, userEvent: "input.paste" });
    this.focus();
  }
  selectAll() {
    this.#view.dispatch({ selection: { anchor: 0, head: this.#view.state.doc.length } });
    this.focus();
  }

  /** Where the cursor is. */
  get position() { return this.#view.state.selection.main.head; }
  /** The selected text in the current file, or "". */
  selectedText() { const { from, to } = this.#view.state.selection.main; return this.#view.state.sliceDoc(from, to); }
  /** The position in the text below a point of the window. */
  at(x, y) { return this.#view.posAtCoords({ x, y }, false); }
  showDrop(x, y) { this.#view.dispatch({ selection: { anchor: this.at(x, y) } }); }

  /** Inserts the Java of a block: a value where the cursor is, a statement on a line of its own, a method at the end of the class. */
  insertBlock(code, at = this.#view.state.selection.main.head) {
    const { doc } = this.#view.state, isMethod = code.startsWith("@Override"), isValue = !isMethod && !/[;}]$/.test(code);
    let line = doc.lineAt(at), from = at, to = at, indent = "", before = "", after = "";
    if (isMethod) {
      const end = doc.toString().lastIndexOf("}");
      line = doc.lineAt(Math.max(0, end));
      from = to = line.from;
      indent = /^\s*/.exec(line.text)[0] + "  ";
      before = line.number > 1 && doc.line(line.number - 1).text.trim() ? "\n" : "";
      after = "\n";
    } else if (!isValue) {
      const closes = /^\s*\}/.test(line.text), space = /^\s*/.exec(line.text)[0];
      if (!line.text.trim()) {
        // the empty line is used; its indentation comes from the text above
        let above = line.number - 1;
        while (above > 0 && !doc.line(above).text.trim()) above--;
        const text = above > 0 ? doc.line(above).text : "";
        indent = /^\s*/.exec(text)[0] + (/\{\s*$/.test(text) ? "  " : "");
        from = line.from;
        to = line.to;
      } else if (closes) {
        indent = space + "  ";
        from = to = line.from;
        after = "\n";
      } else {
        indent = space + (/\{\s*$/.test(line.text) ? "  " : "");
        from = to = line.to;
        before = "\n";
      }
    }
    const text = before + (isValue ? code : code.split("\n").map(l => indent + l).join("\n")) + after;
    // what is most likely to be changed is selected: the first argument, or the condition; in a method, its empty line
    const body = text.indexOf("{\n"), hole = isMethod || /^for/.test(code) ? null : /\((true|"[^"]*"|-?\d+|other|KeyCode\.SPACE)/.exec(text);
    const anchor = hole ? from + hole.index + 1 : isMethod || body >= 0 ? from + text.indexOf("\n", body + 2) : from + text.length;
    this.#view.dispatch({ changes: { from, to, insert: text }, selection: hole ? { anchor, head: anchor + hole[1].length } : { anchor }, scrollIntoView: true, userEvent: "input" });
    this.focus();
  }

  // ---- breakpoints and errors

  toggleBreakpoint(line) {
    const lines = linesOf(this.#view.state);
    this.setBreakpoints(this.#current, lines.includes(line) ? lines.filter(n => n !== line) : [...lines, line]);
    this.#options.onBreakpoints();
  }

  setBreakpoints(path, lines) { this.#change(path, { effects: setBreakpoints.of([...lines]) }); }

  get breakpoints() {
    this.#keep();
    return Object.fromEntries([...this.#states].map(([path, state]) => [path, linesOf(state)]).filter(([, lines]) => lines.length));
  }

  /** `errors`: { path: [{ line, column, text, actions: [{ name, apply }] }] } */
  showErrors(errors) {
    this.#keep();
    for (const [path, state] of this.#states) {
      const doc = state.doc, list = (errors[path] ?? []).map(e => {
        const line = doc.line(Math.max(1, Math.min(e.line, doc.lines))), from = Math.min(line.to, line.from + Math.max(0, e.column - 1));
        const word = /^(?:[\w$]+|"(?:[^"\\]|\\.)*")/.exec(doc.sliceString(from, line.to))?.[0].length ?? 1;
        return { from: Math.min(from, Math.max(line.from, line.to - 1)), to: Math.min(line.to, from + word), severity: "error", message: e.text, renderMessage: e.render, actions: e.actions.map(a => ({ name: a.name, apply: () => a.apply() })) };
      });
      this.#change(path, setDiagnostics(state, list.sort((a, b) => a.from - b.from)));
    }
  }

  /** Marks the line where the program is paused; null: nowhere. */
  showPaused(place) {
    this.#keep();
    for (const path of this.#states.keys()) this.#change(path, { effects: setHere.of(place?.path === path ? place.line : null) });
    if (place) this.reveal(place.line);
  }

  reveal(line, column = 1, focus = false) {
    const at = this.#view.state.doc.line(Math.max(1, Math.min(line, this.#view.state.doc.lines))), position = Math.min(at.to, at.from + column - 1);
    this.#view.dispatch({ ...focus ? { selection: { anchor: position } } : {}, effects: EditorView.scrollIntoView(position, { y: "nearest", yMargin: 60 }) });
    if (focus) this.#view.focus();
  }

  set readOnly(on) {
    this.#locked = on;
    this.#view.dispatch({ effects: this.#readOnly.reconfigure(EditorState.readOnly.of(this.#isLocked(this.#current))) });
  }

  focus() { this.#view.focus(); }
  destroy() { this.#view.destroy(); }
}

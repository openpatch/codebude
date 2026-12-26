// Comments on lines of the code, such as a teacher's: the line is marked, the text stands below it, and both move with the code.
import { RangeSet, StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, GutterMarker, WidgetType, gutter } from "@codemirror/view";

const make = (name, props = {}, ...children) => {
  const node = Object.assign(document.createElement(name), props);
  node.append(...children);
  return node;
};

/** The line a comment is about: the nearest one with the same text, for lines may have come in before it. `now`: where it was last. */
export function lineOf({ now, ...comment }, lines) {
  const { line, code = "" } = now ?? comment;
  const same = !code.trim() ? [] : lines.map((t, i) => t.trim() === code.trim() ? i + 1 : 0).filter(Boolean);
  return same.length ? same.reduce((a, b) => Math.abs(b - line) < Math.abs(a - line) ? b : a) : Math.max(1, Math.min(line, lines.length));
}

const place = StateEffect.define(), change = StateEffect.define();
/** [{ comment, at: start of its line, isSame, isFolded, isWritten }] */
const field = StateField.define({
  create: () => [],
  update(list, transaction) {
    if (transaction.docChanged && list.length) list = list.map(x => ({ ...x, at: transaction.state.doc.lineAt(transaction.changes.mapPos(x.at, 1)).from }));
    for (const e of transaction.effects) {
      if (e.is(place)) {
        const { doc } = transaction.state, lines = doc.toString().split("\n");
        list = e.value.map(comment => {
          const line = lineOf(comment, lines), isSame = !comment.code?.trim() || lines[line - 1].trim() === comment.code.trim(), old = list.find(x => x.comment === comment);
          return { comment, text: comment.text, at: doc.line(line).from, isSame, isFolded: old?.isFolded ?? false, isWritten: false };
        });
      } else if (e.is(change)) list = e.value(list);
    }
    return list;
  },
});

class Remark extends WidgetType {
  constructor(item, options) {
    super();
    this.item = item;
    this.options = options;
  }
  eq({ item }) { return item.comment === this.item.comment && item.text === this.item.text && item.isSame === this.item.isSame && item.isWritten === this.item.isWritten; }
  ignoreEvent() { return true; }
  toDOM(view) {
    const { comment, isSame, isWritten } = this.item, { words, canWrite, canTick, onSave, onRemove, onTick } = this.options, T = words(), box = make("div", { className: "remark", role: "note", ariaLabel: T.comment });
    const button = (textContent, onclick, className = "") => make("button", { type: "button", textContent, onclick, className });
    if (isWritten) {
      const text = make("textarea", { value: comment.text, rows: 3, maxLength: 5000, ariaLabel: T.commentHere }), leave = () => {
        isDone = true;
        view.dispatch({ effects: change.of(list => comment.text ? list.map(x => x.comment === comment ? { ...x, isWritten: false } : x) : list.filter(x => x.comment !== comment)) });
        view.focus();
      }, save = () => {
        if (!text.value.trim() && !comment.text) return leave();
        keep();
        view.focus();
      }, keep = () => {
        isDone = true;
        if (text.value.trim()) onSave(comment, text.value.trim());
        else onRemove(comment);
      };
      let isDone = false;
      // going on elsewhere loses nothing
      box.addEventListener("focusout", e => { if (!isDone && !box.contains(e.relatedTarget) && text.value.trim() && text.value.trim() !== comment.text) setTimeout(() => { if (!isDone) keep(); }); });
      text.onkeydown = e => {
        if (e.key === "Escape") leave();
        else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) save();
        else return;
        e.preventDefault();
        e.stopPropagation();
      };
      box.append(text, make("p", { className: "buttons" }, button(T.saveComment, save, "main"), button(T.cancel, leave)));
      // it can only take the focus when it is in the page
      requestAnimationFrame(() => text.focus());
    } else {
      if (!isSame) box.append(make("p", { className: "about" }, T.wasAbout + " ", make("code", { textContent: comment.code.trim() })));
      box.append(make("p", { textContent: comment.text }));
      if (canTick()) box.append(make("p", { className: "buttons" }, button(`✓ ${T.commentDone}`, () => onTick(comment))));
      if (canWrite()) box.append(make("p", { className: "buttons" }, button(T.changeComment, () => view.dispatch({ effects: change.of(list => list.map(x => x.comment === comment ? { ...x, isWritten: true, isFolded: false } : x)) })), button(T.deleteComment, () => onRemove(comment))));
    }
    // the editor measures boxes without their margins
    return make("div", { className: "remark-place" }, box);
  }
}
const mark = new class extends GutterMarker {
  toDOM() { return make("div", { className: "remark-mark" }); }
}();
const startOf = (state, at) => state.doc.lineAt(at).from;

/** Opens an empty box below the line at a position, or the comment that is there. */
export function writeComment(view, file, at) {
  const line = view.state.doc.lineAt(at), there = view.state.field(field).find(x => x.at === line.from);
  const comment = { id: crypto.randomUUID(), file, line: line.number, code: line.text, text: "" };
  view.dispatch({ effects: change.of(list => there ? list.map(x => x === there ? { ...x, isWritten: true, isFolded: false } : x) : [...list, { comment, text: "", at: line.from, isSame: true, isFolded: false, isWritten: true }]) });
}
export const placeComments = list => place.of(list);
/** Writes into each comment where it is by now. */
export function followComments(state, file) {
  for (const { comment, at } of state.field(field, false) ?? []) {
    const line = state.doc.lineAt(at);
    comment.now = { file, line: line.number, code: line.text.slice(0, 300) };
  }
}

/** `canWrite()`; `canTick()`: whoever reads them can say that one is done, `onTick(comment)`; `file()`: what is shown; `words()`; `onSave(comment, text)`, `onRemove(comment)`. The gutter is only there when it is needed. */
export function comments(options) {
  const press = (view, block) => {
    const at = startOf(view.state, block.from), there = view.state.field(field).filter(x => x.at === at);
    if (there.length) view.dispatch({ effects: change.of(list => list.map(x => x.at === at && !x.isWritten ? { ...x, isFolded: !there[0].isFolded } : x)) });
    else if (options.canWrite()) writeComment(view, options.file(), at);
    return true;
  };
  const strip = gutter({
    class: "cm-remarks", renderEmptyElements: true, initialSpacer: () => mark,
    markers: view => RangeSet.of([...new Set(view.state.field(field).map(x => x.at))].sort((a, b) => a - b).map(at => mark.range(at))),
    domEventHandlers: { mousedown: press },
  });
  return [
    field,
    EditorView.decorations.compute([field, "doc"], state => Decoration.set(state.field(field).flatMap(x => [
      Decoration.line({ class: "remarked" }).range(x.at),
      ...x.isFolded ? [] : [Decoration.widget({ widget: new Remark(x, options), block: true, side: 1 }).range(state.doc.lineAt(x.at).to)],
    ]), true)),
    EditorView.editorAttributes.of(() => ({ class: options.canWrite() ? "can-remark" : "" })),
    strip,
  ];
}

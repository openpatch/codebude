// Completes Java: javac tells what can stand at the cursor, the reference what it does.
import { snippet } from "@codemirror/autocomplete";
import { syntaxTree } from "@codemirror/language";
import { jdkHelp, sameAs } from "./jdk-help.js";

const KEYWORDS = "abstract boolean break byte case catch char class continue default do double else enum extends false final finally float for if implements import instanceof int interface long new null package private protected public record return short static super switch this throw throws true try var void while".split(" ");
const SNIPPETS = [
  ["for", "for (int i = 0; i < …)", "for (int ${i} = 0; ${i} < ${n}; ${i}++) {\n\t${}\n}"], ["for", "for (… : list)", "for (${var} ${x} : ${list}) {\n\t${}\n}"],
  ["while", "while (…) { }", "while (${condition}) {\n\t${}\n}"], ["if", "if (…) { }", "if (${condition}) {\n\t${}\n}"], ["if", "if (…) { } else { }", "if (${condition}) {\n\t${}\n} else {\n\t${}\n}"],
  ["sout", "System.out.println(…)", "System.out.println(${});"], ["main", "public static void main", "public static void main(String[] args) {\n\t${}\n}"],
];

const simple = name => name.split(/[.$]/).at(-1);
const bare = type => simple(type.replace(/<.*>/s, "").replace("...", "[]"));
export const signature = item => item.name + (item.params ? `(${item.params.map(p => p.name ? `${p.type} ${p.name}` : p.type).join(", ")})` : "");

/** What the reference says about this member: { text, block, url }, or null. */
export function describe(item, reference, german) {
  const owner = simple(item.owner || ""), found = reference.filter(r => r.class === owner && r.name === item.name && (r.params?.length ?? -1) === (item.params?.length ?? -1));
  const best = found.find(r => r.params.every((p, i) => bare(p.type) === bare(item.params[i].type))) ?? found[0];
  if (best) return { text: (german ? best.de ?? best.about : best.about) ?? "", block: best.block, url: best.url };
  const words = (jdkHelp[owner] ?? jdkHelp[sameAs[owner]])?.[item.name];
  return words && /^java\.|^$/.test(item.owner.slice(0, 5)) ? { text: words[german ? 1 : 0] } : null;
}

/** The description of a member as an element. */
export function card(item, help) {
  const box = document.createElement("div"), code = document.createElement("code");
  box.className = "about";
  code.textContent = `${item.type && item.kind !== "class" ? item.type + " " : ""}${signature(item)}`;
  box.append(code);
  if (help?.text) box.append(Object.assign(document.createElement("p"), { textContent: help.text }));
  if (help?.block) box.append(Object.assign(document.createElement("small"), { textContent: "Scratch: " + help.block }));
  else if (item.owner && item.owner !== item.name) box.append(Object.assign(document.createElement("small"), { textContent: item.owner }));
  return box;
}

/** A description that needs no reference: the code, and what it does. */
export function plainCard(code, text) {
  const box = document.createElement("div");
  box.className = "about";
  box.append(Object.assign(document.createElement("code"), { textContent: code }));
  if (text) box.append(Object.assign(document.createElement("p"), { textContent: text, style: "white-space: pre-line; max-height: 40vh; overflow: auto" }));
  return box;
}

const KINDS = { function: "method", method: "method", param: "variable", statement: "variable", instance: "variable", property: "property", module: "namespace", path: "text" };
/** Completes what a runner answers: { from, items: [{ label, type, detail, insert, cursor }] }. `ask(text, position)`, `info(index)`. */
export function plainCompletion({ ask, info }) {
  return async context => {
    if (!context.explicit && !/[\p{L}\p{N}_.@#(, ]$/u.test(context.state.sliceDoc(context.pos - 1, context.pos))) return null;
    if (/String|Comment/.test(syntaxTree(context.state).resolveInner(context.pos, -1).name)) return null;
    const found = await ask(context.state.doc.toString(), context.pos);
    if (!found?.items.length || context.aborted) return null;
    return {
      from: found.from, validFor: /^[\p{L}\p{N}_]*$/u,
      options: found.items.map((item, i) => ({
        label: item.label, type: KINDS[item.type] ?? item.type, detail: item.detail || undefined, boost: -i / 10,
        info: item.about ? () => plainCard(item.label, item.about) : item.insert || !info ? undefined : async () => {
          const text = await info(i);
          return text ? plainCard(item.label, text) : null;
        },
        apply: item.insert ? (view, _, from, to) => view.dispatch({ changes: { from, to, insert: item.insert }, selection: { anchor: from + item.cursor }, userEvent: "input.complete" }) : undefined,
      })),
    };
  };
}

/** Puts a call into the code: its parameters are places to jump to with Tab, and a statement ends with a semicolon. */
function call(item) {
  return (view, completion, from, to) => {
    const { doc } = view.state, line = doc.lineAt(to), rest = view.state.sliceDoc(to, line.to);
    if (rest.startsWith("(")) return view.dispatch({ changes: { from, to, insert: item.name }, selection: { anchor: from + item.name.length } });
    const end = item.type === "void" && !rest.trim() ? ";" : "";
    snippet(`${item.name}(${item.params.map(p => `\${${(p.name || bare(p.type)).replace(/[{}]/g, "")}}`).join(", ")})${end}`)(view, completion, from, to);
  };
}

/** A whole method that replaces the one of the superclass. */
function override(item) {
  return (view, completion, from, to) => {
    const line = view.state.doc.lineAt(from), start = line.from + /^\s*/.exec(line.text)[0].length, body = item.type === "void" ? "" : `return super.${item.name}(${item.params.map(p => p.name).join(", ")});`;
    snippet(`@Override\n${item.access || "public"} ${item.type} ${item.name}(${item.params.map((p, i) => `${p.type} ${p.name || "p" + (i + 1)}`).join(", ")}) {\n\t\${${body}}\n}`)(view, completion, start, to);
  };
}

/**
 * `ask(text, position)`: what javac says; `classes()`: [{ name, path }], path null for the program's own ones;
 * `reference()`: the entries of the libraries; `onImport(line)`; `isGerman()`.
 */
export function javaCompletion({ ask, classes, reference, onImport, isGerman }) {
  return async context => {
    const node = syntaxTree(context.state).resolveInner(context.pos, -1);
    if (/String|Comment|Character/.test(node.name) || /^\s*(import|package)\b/.test(context.state.doc.lineAt(context.pos).text)) return null;
    const word = context.matchBefore(/[\p{L}_$][\p{L}\p{N}_$]*/u), from = word?.from ?? context.pos, before = context.state.sliceDoc(Math.max(0, from - 200), from);
    const isMember = /\.\s*$/.test(before) && !/\d\.$/.test(before) && !/\.\.$/.test(before);
    if (!isMember && !word && !context.explicit || /\d$/.test(before)) return null;
    const german = isGerman(), text = context.state.doc.toString();
    const isNew = /\bnew\s+$/.test(before), isType = /\b(extends|implements|instanceof)\s+$|<\s*$/.test(before), isAnnotation = /@$/.test(before);
    const [found, all] = await Promise.all([isNew || isType || isAnnotation ? null : ask(text, context.pos).catch(() => null), reference()]);
    if (context.aborted) return null;
    const options = [];
    for (const item of found?.items ?? []) {
      const isInherited = found.on && simple(item.owner) !== bare(found.on), isObject = item.owner === "java.lang.Object";
      const rank = { variable: 40, field: 25, constant: 0, method: 20, override: 30, class: 0 }[item.kind] - (isObject ? 40 : isInherited ? 4 : 0) - (!found.static && item.static ? 25 : 0) + (item.kind === "override" && /^(run|when)/.test(item.name) ? 15 : 0) - Math.min(item.params?.length ?? 0, 5); // of several versions, the simplest first
      options.push({
        label: signature(item), detail: item.kind === "override" ? "@Override" : item.type ?? "", type: { method: "method", override: "method", variable: "variable", constant: "constant", class: "class" }[item.kind] ?? "property", boost: rank,
        info: () => card(item, describe(item, all, german)),
        apply: item.kind === "method" ? call(item) : item.kind === "override" ? override(item) : item.name,
      });
    }
    if (!isMember) {
      if (isAnnotation) options.push({ label: "Override", type: "keyword" }, { label: "Test", type: "keyword" });
      const seen = new Set();
      for (const c of isAnnotation ? [] : classes()) {
        if (seen.has(c.name + c.path)) continue;
        seen.add(c.name + c.path);
        options.push({
          label: c.name, detail: c.path?.slice(0, c.path.lastIndexOf(".")) ?? "", type: "class", boost: (isNew || isType ? 20 : -10) + (c.path ? 0 : 10),
          apply: (view, completion, at, to) => {
            if (isNew && view.state.sliceDoc(to, to + 1) !== "(") snippet(c.name + "(${})")(view, completion, at, to);
            else view.dispatch({ changes: { from: at, to, insert: c.name }, selection: { anchor: at + c.name.length } });
            if (c.path && !c.path.startsWith("java.lang.")) onImport(c.path);
          },
        });
      }
      if (!isNew && !isType && !isAnnotation) {
        const isClassBody = found?.items.some(i => i.kind === "override");
        for (const k of KEYWORDS) options.push({ label: k, type: "keyword", boost: -5 });
        for (const [label, detail, code] of SNIPPETS) if (!isClassBody || label === "main") options.push({ label, displayLabel: detail, detail: "", type: "keyword", boost: 5, apply: snippet(code) });
      }
    }
    return options.length ? { from, options, validFor: /^[\p{L}\p{N}_$]*$/u } : null;
  };
}

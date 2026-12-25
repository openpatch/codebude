// Reads from ordinary Java what stands on a stage, and changes that code: the part of the stage designer without a surface.
// It follows only what can be told without running the program: `new`, calls with plain numbers and texts, `add`.
// Whatever a program computes stays as it is ("code").

/** The text with comments and the content of literals blanked; positions stay the same. */
export function mask(text) {
  return text.replace(/\/\*[\s\S]*?(?:\*\/|$)|\/\/.*|"""[\s\S]*?(?:"""|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?/g, m => m[0] === "/" ? m.replace(/[^\n]/g, " ") : m[0] + m.slice(1, -1).replace(/[^\n]/g, " ") + (m.length > 1 ? m.at(-1) : ""));
}
const CLOSE = { "(": ")", "{": "}", "[": "]" };
/** The position of the bracket that closes the one at `at`. */
function closing(code, at) {
  const open = code[at], close = CLOSE[open];
  for (let i = at, depth = 0; i < code.length; i++) {
    if (code[i] === open) depth++;
    else if (code[i] === close && --depth === 0) return i;
  }
  return code.length;
}
/** Members of a class or statements of a block: [{ from, to }]. */
function statements(code, from, to) {
  const found = [];
  let start = from;
  const end = at => {
    while (start < at && /\s/.test(code[start])) start++;
    if (at > start) found.push({ from: start, to: at });
    start = at;
  };
  for (let i = from; i < to; i++) {
    if (code[i] === "(" || code[i] === "[") i = closing(code, i);
    else if (code[i] === ";") end(i + 1);
    else if (code[i] === "{") {
      const isValue = /=|\bnew\b/.test(code.slice(start, i).replace(/\([^]*?\)/g, ""));
      i = closing(code, i);
      if (!isValue && !/^\s*(else|catch|finally|while)\b/.test(code.slice(i + 1, to))) end(i + 1);
    }
  }
  return found;
}
function parts(code, from, to) {
  const found = [];
  let start = from;
  for (let i = from; i <= to; i++) {
    if (i === to || code[i] === ",") {
      let a = start, b = i;
      while (a < b && /\s/.test(code[a])) a++;
      while (b > a && /\s/.test(code[b - 1])) b--;
      if (b > a) found.push({ from: a, to: b });
      start = i + 1;
    } else if (CLOSE[code[i]]) i = Math.min(to, closing(code, i));
    if (i === to && start <= to && code[to] !== ",") {
      let a = start, b = to;
      while (a < b && /\s/.test(code[a])) a++;
      while (b > a && /\s/.test(code[b - 1])) b--;
      if (b > a && found.at(-1)?.from !== a) found.push({ from: a, to: b });
      break;
    }
  }
  return found;
}

/** All classes of the project: name → { name, parent, path, text, code, from, to, constructors, fields, methods }. */
function classesOf(files) {
  const classes = new Map();
  for (const [path, text] of Object.entries(files)) {
    if (!path.endsWith(".java")) continue;
    const code = mask(text);
    for (const m of code.matchAll(/\bclass\s+(\w+)\s*(?:<[^{]*?>)?\s*(?:extends\s+([\w.]+))?[^{;]*\{/g)) {
      const from = m.index + m[0].length, to = closing(code, from - 1), c = { name: m[1], parent: m[2]?.split(".").at(-1) ?? null, path, text, code, from, to, constructors: [], fields: [], methods: new Map() };
      for (const s of statements(code, from, to)) {
        const head = code.slice(s.from, s.to).replace(/^(?:@\w+(?:\([^)]*\))?\s*|(?:public|protected|private|static|final|synchronized|abstract)\s+)*/, ""), at = s.to - head.length;
        const method = /^(?:(?:<[^>]*>\s*)?[\w.<>[\],? ]+\s+)?(\w+)\s*\(/.exec(head), brace = code.indexOf("{", at);
        if (method && brace >= 0 && brace < s.to && !/^[^(]*=/.test(head)) {
          const open = at + method[0].length - 1, close = closing(code, open), entry = { ...s, params: parts(code, open + 1, close).map(p => /(\w+)$/.exec(code.slice(p.from, p.to))?.[1]), body: brace + 1, end: closing(code, brace) };
          if (method[1] === c.name && /^\w+\s*\(/.test(head)) c.constructors.push(entry); else c.methods.set(method[1], entry);
          continue;
        }
        const field = /^([A-Z][\w.]*)(?:<[^=;]*>)?\s+(\w+(?:\s*,\s*\w+)*)\s*(=|;)/.exec(head);
        if (field) c.fields.push({ ...s, type: field[1].split(".").at(-1), names: field[2].split(/\s*,\s*/), value: field[3] === "=" ? at + field[0].length : null });
      }
      classes.set(c.name, c);
    }
  }
  return classes;
}
/** The library's class that a class of the project comes from. */
function rootOf(classes, name) {
  const seen = new Set();
  while (classes.has(name) && !seen.has(name)) {
    seen.add(name);
    name = classes.get(name).parent;
  }
  return name;
}
const NO_FIGURES = new Set(["Pen", "Group", "Stage", "Timer", "Window", "Camera", "Shader", "Color", "String", "Random"]);

/** A literal, or a parameter that got one: { value, at: { path, from, to } }; null if the program computes it. */
function valueOf(c, { from, to }, values) {
  const text = c.text.slice(from, to), at = { path: c.path, from, to };
  if (/^[-+]?\s*(\d[\d_]*\.?\d*|\.\d+)[fFdDlL]?$/.test(text)) return { value: Number(text.replace(/[\s_fFdDlL]/g, "")), at };
  if (/^"(?:\\.|[^"\\])*"$/.test(text)) try { return { value: JSON.parse(text), at }; } catch { return null; }
  if (text === "true" || text === "false") return { value: text === "true", at };
  if (/^RotationStyle\.\w+$/.test(text)) return { value: text.slice(14), at };
  return values?.get(text) ?? null;
}
const fileName = path => path.slice(path.lastIndexOf("/") + 1).replace(/\.[^.]+$/, "");

const fresh = () => ({ x: { value: 0 }, y: { value: 0 }, size: { value: 100 }, direction: { value: 90 }, style: "ALL_AROUND", visible: true, costumes: [], costume: 0, center: null, text: null });
/** What a call does to a figure. `args`: values, null for what the program computes. */
function apply(s, method, args) {
  const set = (key, v) => { s[key] = v ? { ...v } : { value: s[key].value, isCode: true }; }, add = (key, v, sign = 1) => { s[key] = { value: s[key].value + (v?.value ?? 0) * sign, isCode: true }; };
  const text = i => typeof args[i]?.value === "string" ? args[i].value : null, n = i => typeof args[i]?.value === "number" ? args[i].value : null;
  switch (method) {
    case "setPosition": set("x", args.length === 2 ? args[0] : null); set("y", args.length === 2 ? args[1] : null); break;
    case "setX": set("x", args[0]); break;
    case "setY": set("y", args[0]); break;
    case "changeX": add("x", args[0]); break;
    case "changeY": add("y", args[0]); break;
    case "changePosition": case "goToRandomPosition": case "goToSprite": case "goToMousePointer": case "move": set("x", null); set("y", null); break;
    case "setSize": set("size", args[0]); break;
    case "changeSize": add("size", args[0]); break;
    case "setDirection": set("direction", args[0]); break;
    case "turnRight": add("direction", args[0]); break;
    case "turnLeft": add("direction", args[0], -1); break;
    case "pointTowards": case "pointTowardsMousePointer": set("direction", null); break;
    case "setRotationStyle": s.style = args[0]?.value ?? s.style; break;
    case "setRotationCenter": s.center = n(0) === null || n(1) === null ? null : [n(0), n(1)]; break;
    case "hide": s.visible = false; break;
    case "show": s.visible = true; break;
    case "addCostume": {
      const path = args.length === 1 ? text(0) : text(1);
      if (path) s.costumes.push({ name: args.length === 1 ? fileName(path) : text(0), path, part: args.length === 6 && [2, 3, 4, 5].every(i => n(i) !== null) ? [n(2), n(3), n(4), n(5)] : null });
      break;
    }
    case "addCostumes": if (text(1)) s.costumes.push({ name: text(0) + "0", path: text(1), part: [0, 0, n(2) ?? 32, n(3) ?? 32] }); break;
    case "addAnimation": {
      const isSheet = args.length >= 5 || args.length === 4 && !/%\d*d/.test(text(1) ?? ""), first = args.length === 4 ? n(2) ?? 1 : 1;
      if (text(1)) s.costumes.push({ name: text(0), path: text(1).replace(/%(0?)(\d*)d/, (_, zero, w) => String(first).padStart(Number(w) || 0, zero || " ")), part: isSheet ? [0, 0, n(2) ?? 32, n(3) ?? 32] : null });
      break;
    }
    case "switchCostume": {
      const i = text(0) !== null ? s.costumes.findIndex(c => c.name === text(0)) : n(0) !== null ? n(0) - 1 : -1;
      if (s.costumes[i]) s.costume = i;
      break;
    }
    case "setText": case "showText": s.text = text(0) ?? s.text; break;
  }
}
/** The call that a statement is: { on, method, args: ranges }, or null. */
function callOf(c, { from, to }) {
  const m = /^(?:this\s*\.\s*)?(?:(\w+)\s*\.\s*)?(\w+)\s*\(/.exec(c.code.slice(from, to));
  if (!m || m[1] === "super") return null;
  const open = from + m[0].length - 1, close = closing(c.code, open);
  return /^\s*;$/.test(c.code.slice(close + 1, to)) ? { on: m[1] ?? null, method: m[2], args: parts(c.code, open + 1, close) } : null;
}
/** How a new figure looks after its constructor. */
function build(classes, type, args, depth = 0) {
  const c = classes.get(type);
  if (!c || depth > 12) {
    const s = fresh();
    if (type === "Sprite" && args.length === 2) apply(s, "addCostume", args);
    if (type === "Text" && args.length >= 3) {
      s.text = args[0]?.value ?? null;
      apply(s, "setPosition", args.slice(1, 3));
    }
    return s;
  }
  const own = c.constructors.find(k => k.params.length === args.length), values = new Map(own?.params.map((name, i) => [name, args[i]]) ?? []), list = own ? statements(c.code, own.body, own.end) : [];
  const start = list[0] && /^(super|this)\s*\(/.exec(c.code.slice(list[0].from, list[0].to)), given = start ? parts(c.code, list[0].from + start[0].length, closing(c.code, list[0].from + start[0].length - 1)).map(a => valueOf(c, a, values)) : [];
  const s = build(classes, start?.[1] === "this" ? type : c.parent, given, depth + 1);
  const run = (list, depth) => {
    for (const one of list) {
      const call = callOf(c, one);
      if (!call || call.on) continue;
      const helper = !call.args.length && c.methods.get(call.method);
      if (helper && depth < 4) run(statements(c.code, helper.body, helper.end), depth + 1);
      else apply(s, call.method, call.args.map(a => valueOf(c, a, values)));
    }
  };
  run(list, 0);
  return s;
}

/** Classes of the project that are stages: [{ name, path }]. */
export const stagesOf = files => {
  const classes = classesOf(files);
  return [...classes.values()].filter(c => rootOf(classes, c.name) === "Stage").map(({ name, path }) => ({ name, path }));
};
/** Classes of the project whose figures can be made without values. */
export const figuresOf = files => {
  const classes = classesOf(files);
  return [...classes.values()].filter(c => rootOf(classes, c.name) === "Sprite" && (!c.constructors.length || c.constructors.some(k => !k.params.length)) && !new RegExp(`\\babstract\\s+class\\s+${c.name}\\b`).test(c.code)).map(c => ({ name: c.name, path: c.path, costume: build(classes, c.name, []).costumes[0] ?? null }));
};

/**
 * The stage in this class: { name, path, width, height, color, backdrop, figures }. A figure: { name, type, x, y, size, direction, … }
 * with values { value, at?, isCode? }; `at` is the literal in the code, `isCode` says that the program computes it.
 */
export function readStage(files, name) {
  const classes = classesOf(files), c = classes.get(name);
  if (!c) return null;
  const stage = { name, path: c.path, width: 480, height: 360, color: null, backdrop: null, figures: [], c, classes }, own = c.constructors[0] ?? null, variables = new Map(), list = own ? statements(c.code, own.body, own.end) : [];
  for (const k of classes.values()) {
    const size = /\bnew\s+Window\s*\(\s*(\d+)\s*,\s*(\d+)/.exec(k.code) ?? (rootOf(classes, k.name) === "Window" ? /\bsuper\s*\(\s*(\d+)\s*,\s*(\d+)/.exec(k.code) : null);
    if (size) [stage.width, stage.height] = [Number(size[1]), Number(size[2])];
  }
  /** `new T(…)` at this position: { type, args, to } */
  const created = at => {
    const m = /^\s*new\s+([\w.]+)\s*(?:<[^(]*>)?\s*\(/.exec(c.code.slice(at));
    if (!m) return null;
    const open = at + m[0].length - 1, close = closing(c.code, open);
    return { type: m[1].split(".").at(-1), args: parts(c.code, open + 1, close).map(a => valueOf(c, a, null)), from: at + m[0].indexOf("new"), to: close + 1 };
  };
  const figure = (name, made, more) => ({ name, type: made.type, made, field: null, statement: null, calls: [], add: null, locked: new Set(), ...build(classes, made.type, made.args), kind: rootOf(classes, made.type), ...more });
  for (const field of c.fields) for (const name of field.names) {
    const made = field.value === null ? null : created(field.value);
    variables.set(name, made ? figure(name, made, { field }) : { name, type: field.type, field, isEmpty: true });
  }
  for (const s of list) {
    const code = c.code.slice(s.from, s.to), assigned = /^(?:(?:final\s+)?([\w.]+)(?:<[^=]*>)?\s+)?(?:this\s*\.\s*)?(\w+)\s*=(?!=)/.exec(code);
    if (assigned) {
      const made = created(s.from + assigned[0].length);
      if (made) variables.set(assigned[2], figure(assigned[2], made, { field: assigned[1] ? null : variables.get(assigned[2])?.field ?? null, statement: s }));
      else variables.delete(assigned[2]);
      continue;
    }
    const call = callOf(c, s);
    if (call && call.on === null) {
      const args = call.args.map(a => valueOf(c, a, null));
      if (call.method === "add" && call.args.length === 1) {
        const [arg] = call.args, made = created(arg.from), named = /^(?:this\s*\.\s*)?(\w+)$/.exec(c.code.slice(arg.from, arg.to))?.[1];
        const f = made ? figure(null, made, {}) : variables.get(named);
        if (f && !f.isEmpty && !f.add && !NO_FIGURES.has(f.kind)) {
          f.add = s;
          stage.figures.push(f);
        }
        continue;
      }
      if (call.method === "setColor") stage.color = args.length === 3 && args.every(a => typeof a?.value === "number") ? `rgb(${args.map(a => a.value).join(" ")})` : typeof args[0]?.value === "string" ? args[0].value : stage.color;
      if (call.method === "addBackdrop" && !stage.backdrop) {
        const path = args.length === 1 ? args[0] : args[1];
        if (typeof path?.value === "string") stage.backdrop = { path: path.value, name: args.length === 1 ? fileName(path.value) : args[0]?.value, isStretched: args[2]?.value === true, args: [call.args[0].from, call.args.at(-1).to], statement: s };
      }
      continue;
    }
    const on = call && variables.get(call.on);
    if (on && !on.isEmpty) {
      on.calls.push(s);
      apply(on, call.method, call.args.map(a => valueOf(c, a, null)));
      continue;
    }
    // in a loop, a condition, a lambda …: the program decides
    for (const f of variables.values()) if (!f.isEmpty && new RegExp(`\\b${f.name}\\s*\\.\\s*(set(Position|X|Y|Size|Direction)|change(X|Y|Size|Position)|goTo\\w+|glide|turn\\w+|point\\w+)\\s*\\(`).test(code)) for (const key of ["x", "y", "size", "direction"]) f[key].isCode = true;
  }
  return stage;
}

// ---- changes: lists of { path, from, to, insert }, or null if the code does not allow them

const lineStart = (text, at) => text.lastIndexOf("\n", at - 1) + 1;
const indentAt = (text, at) => /^[ \t]*/.exec(text.slice(lineStart(text, at)))[0];
/** Behind a statement and the comment on its line. */
const behind = (text, at) => at + /^(?:[ \t]*\/\/.*)?/.exec(text.slice(at))[0].length;
/** The indentation of statements in the stage's constructor. */
function indents({ c }) {
  const member = c.fields[0] ?? c.constructors[0] ?? [...c.methods.values()][0], outer = indentAt(c.text, c.from - 1), inner = member && /\n\s*$/.test(c.text.slice(c.from, member.from)) || member && lineStart(c.text, member.from) > c.from - 1 ? indentAt(c.text, member.from) : outer + "  ";
  return { member: inner, statement: inner + (inner.slice(outer.length) || "  ") };
}
/** Whole lines, if nothing else stands on them. */
function lines(text, { from, to }) {
  const start = lineStart(text, from), end = text.indexOf("\n", to), rest = text.slice(to, end < 0 ? text.length : end);
  return !text.slice(start, from).trim() && !rest.replace(/\/\/.*/, "").trim() ? { from: start, to: end < 0 ? text.length : end + 1 } : { from, to };
}
const own = f => f.field && !f.statement || f.field ? `this.${f.name}` : f.name;
const lower = name => {
  const found = name[0].toLowerCase() + name.slice(1);
  return /^(class|new|int|double|float|long|short|byte|char|boolean|if|else|for|while|do|switch|case|default|this|super|void|return|break|continue|try|catch|final|static|public|private|protected|import|package|enum|interface|abstract)$/.test(found) ? found + "1" : found;
};
function freeName({ c }, wanted) {
  for (let i = 1; ; i++) {
    const name = wanted + (i > 1 ? i : "");
    if (!new RegExp(`\\b${name}\\b`).test(c.code)) return name;
  }
}

/** Gives a figure other values: `values` maps "position" to [x, y], "size" and "direction" to a number. */
export function change(stage, f, key, value) {
  const { c } = stage, keys = key === "position" ? ["x", "y"] : [key], values = [value].flat().map(v => String(Math.round(v * 100) / 100));
  if (keys.some(k => f[k].isCode && !isOutside(stage, f, k))) return null;
  if (keys.every(k => f[k].at?.path === c.path && f[k].at.from >= c.from && f[k].at.to <= c.to)) return keys.map((k, i) => ({ path: c.path, from: f[k].at.from, to: f[k].at.to, insert: values[i] }));
  const method = { position: "setPosition", size: "setSize", direction: "setDirection" }[key], call = on => `${on}.${method}(${values.join(", ")});`;
  if (f.name === null) {
    // it needs a name first
    const name = freeName(stage, lower(f.type)), indent = indentAt(c.text, f.add.from);
    return [{ path: c.path, from: f.add.from, to: f.add.to, insert: `${f.type} ${name} = ${c.text.slice(f.made.from, f.add.to).replace(/\)\s*;$/, "")};\n${indent}${call(name)}\n${indent}this.add(${name});` }];
  }
  const after = f.calls.at(-1) ?? f.statement;
  if (after) return [{ path: c.path, from: behind(c.text, after.to), to: behind(c.text, after.to), insert: `\n${indentAt(c.text, after.from)}${call(own(f))}` }];
  return [{ path: c.path, from: f.add.from, to: f.add.from, insert: `${call(own(f))}\n${indentAt(c.text, f.add.from)}` }];
}
/** Whether the value is computed in the figure's own class and not on the stage; then the stage can set another one. */
function isOutside({ classes, c }, f, key) {
  return !!build(classes, f.type, f.made.args)[key].isCode && !f.calls.some(s => new RegExp(`\\.\\s*(set|change|goTo|glide|turn|point|move)`).test(c.code.slice(s.from, s.to)));
}

/** Takes a figure off the stage, with all that belongs to it; null if other code uses it. */
export function remove(stage, f) {
  const { c } = stage, ranges = [f.add, f.statement, ...f.calls, f.field?.names.length === 1 ? f.field : null].filter(Boolean);
  if (f.name !== null) {
    if (f.field && f.field.names.length > 1) return null;
    let rest = c.code.slice(c.from, c.to).split("");
    for (const r of ranges) rest.fill(" ", r.from - c.from, r.to - c.from);
    if (new RegExp(`\\b${f.name}\\b`).test(rest.join(""))) return null;
  }
  return ranges.map(r => ({ path: c.path, ...lines(c.text, r), insert: "" })).sort((a, b) => a.from - b.from);
}

/** Puts a figure before or behind all others. */
export function reorder(stage, f, toFront) {
  const { c, figures } = stage, others = figures.filter(o => o.add.from !== f.add.from);
  if (!others.length) return [];
  const take = list => list.map(r => c.text.slice(r.from, r.to)).join("\n" + indentAt(c.text, f.add.from)), cut = list => list.map(r => ({ path: c.path, ...lines(c.text, r), insert: "" }));
  if (toFront) {
    const last = others.reduce((a, b) => a.add.to > b.add.to ? a : b).add;
    return last.to < f.add.from ? [] : [...cut([f.add]), { path: c.path, from: behind(c.text, last.to), to: behind(c.text, last.to), insert: `\n${indentAt(c.text, last.from)}${take([f.add])}` }];
  }
  const all = [f.statement, ...f.calls, f.add].filter(Boolean).sort((a, b) => a.from - b.from), first = Math.min(...others.flatMap(o => [o.statement, ...o.calls, o.add].filter(Boolean).map(s => s.from)));
  if (all.at(-1).from < Math.min(...others.map(o => o.add.from))) return [];
  if (others.some(o => o.name && all.some(s => new RegExp(`\\b${o.name}\\b`).test(c.code.slice(s.from, s.to))))) return null;
  const mine = all.filter(s => s.from > first);
  return [{ path: c.path, from: first, to: first, insert: `${take(mine)}\n${indentAt(c.text, first)}` }, ...cut(mine)].sort((a, b) => a.from - b.from);
}

/** Code at the end of what the constructor adds; makes a constructor if there is none. */
function inConstructor(stage, code) {
  const { c, figures } = stage, { member, statement } = indents(stage), k = c.constructors[0], text = code.map(l => statement + l).join("\n");
  if (!k) {
    const after = c.fields.at(-1);
    return after ? { path: c.path, from: behind(c.text, after.to), to: behind(c.text, after.to), insert: `\n\n${member}public ${c.name}() {\n${text}\n${member}}` } : { path: c.path, from: c.from, to: c.from, insert: `\n${member}public ${c.name}() {\n${text}\n${member}}\n` };
  }
  const last = figures.map(f => f.calls.reduce((a, b) => a.to > b.to ? a : b, f.add)).sort((a, b) => a.to - b.to).at(-1) ?? stage.backdrop?.statement;
  if (last) return { path: c.path, from: behind(c.text, last.to), to: behind(c.text, last.to), insert: "\n" + text };
  const list = statements(c.code, k.body, k.end), first = list[0] && /^(super|this)\s*\(/.test(c.code.slice(list[0].from)) ? list[0].to : k.body;
  return { path: c.path, from: first, to: first, insert: `\n${text}${list.length || c.text.slice(first, k.end).includes("\n") ? "" : `\n${member}`}` };
}

/** Puts a new figure of a class on the stage. */
export function add(stage, type, x = 0, y = 0) {
  const { c, figures } = stage, name = freeName(stage, lower(type)), { member } = indents(stage), position = x || y ? [`${Math.round(x)}, ${Math.round(y)}`] : [];
  // as the others are made: in fields or in variables of the constructor
  if (figures.length && figures.every(f => !f.field)) return [inConstructor(stage, [`${type} ${name} = new ${type}();`, ...position.map(p => `${name}.setPosition(${p});`), `this.add(${name});`])];
  const into = inConstructor(stage, [...position.map(p => `this.${name}.setPosition(${p});`), `this.add(this.${name});`]), field = `private ${type} ${name} = new ${type}();`, last = c.fields.at(-1);
  if (last && behind(c.text, last.to) === into.from) return [{ ...into, insert: `\n${member}${field}${into.insert}` }];
  if (last) return [{ path: c.path, from: behind(c.text, last.to), to: behind(c.text, last.to), insert: `\n${member}${field}` }, into];
  if (into.from === c.from) return [{ ...into, insert: `\n${member}${field}\n${into.insert}` }];
  return [{ path: c.path, from: c.from, to: c.from, insert: `\n${member}${field}\n` }, into];
}

/** Another first backdrop: a file or the name of a bundled picture. */
export function setBackdrop(stage, path) {
  const { c } = stage, args = path.includes(".") ? `${JSON.stringify(fileName(path))}, ${JSON.stringify(path)}` : JSON.stringify(path);
  if (stage.backdrop) return [{ path: c.path, from: stage.backdrop.args[0], to: stage.backdrop.args[1], insert: args + (stage.backdrop.isStretched ? path.includes(".") ? ", true" : `, ${JSON.stringify(path)}, true` : "") }];
  const k = c.constructors[0], line = `this.addBackdrop(${args});`;
  if (!k) return [inConstructor(stage, [line])];
  const list = statements(c.code, k.body, k.end), first = list[0] && /^(super|this)\s*\(/.test(c.code.slice(list[0].from)) ? list[0].to : k.body, { member, statement } = indents(stage);
  return [{ path: c.path, from: first, to: first, insert: `\n${statement}${line}${list.length || c.text.slice(first, k.end).includes("\n") ? "" : `\n${member}`}` }];
}

/** The class of a new figure with this picture: { path, name, text }. */
export function newFigure(files, stage, picture) {
  const words = fileName(picture).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/@\dx$/, "").split(/[^A-Za-z0-9]+/).filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(""), base = /^[A-Z]/.test(words) ? words : "Figure" + words;
  let name = base;
  const taken = new Set([...stage.classes.keys(), "Sprite", "Stage", "Window", "Text", "Pen", "Color", "Timer", "Random", "Object", "String", "System", "Math", "Record"]), folder = stage.path.slice(0, stage.path.lastIndexOf("/") + 1);
  for (let i = 2; taken.has(name) || files[`${folder}${name}.java`] !== undefined; i++) name = base + i;
  const pkg = /^\s*package\s+[\w.]+\s*;/m.exec(stage.c.text)?.[0].trim(), args = picture.includes(".") ? `${JSON.stringify(fileName(picture))}, ${JSON.stringify(picture)}` : JSON.stringify(picture);
  return { name, path: `${folder}${name}.java`, text: `${pkg ? pkg + "\n\n" : ""}import org.openpatch.scratch.*;\n\npublic class ${name} extends Sprite {\n  public ${name}() {\n    this.addCostume(${args});\n  }\n}\n` };
}

/** A text after changes. */
export const changed = (text, changes) => [...changes].sort((a, b) => b.from - a.from || b.to - a.to).reduce((t, { from, to, insert }) => t.slice(0, from) + insert + t.slice(to), text);

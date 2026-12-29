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
          const open = at + method[0].length - 1, close = closing(code, open), given = parts(code, open + 1, close).map(p => /^(?:final\s+)?(.*?)\s*(\w+)$/s.exec(code.slice(p.from, p.to))), entry = { ...s, params: given.map(g => g?.[2]), types: given.map(g => g?.[1]), body: brace + 1, end: closing(code, brace) };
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
  if (/^TextStyle\.\w+$/.test(text)) return { value: text.slice(10), at };
  return values?.get(text) ?? null;
}
const fileName = path => path.slice(path.lastIndexOf("/") + 1).replace(/\.[^.]+$/, "");

const fresh = () => ({ x: { value: 0 }, y: { value: 0 }, size: { value: 100 }, direction: { value: 90 }, style: "ALL_AROUND", visible: true, costumes: [], costume: 0, center: null, text: null, width: { value: 0 }, textStyle: "PLAIN" });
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
    case "setWidth": set("width", args[0]); break;
    case "setStyle": s.textStyle = args[0]?.value ?? s.textStyle; break;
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
      if (args.length > 3) apply(s, "setWidth", [args[3]]);
      if (args.length > 4) apply(s, "setStyle", [args[4]]);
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
const NUMBERS = /^(double|float|int|long|short|byte)$/, SIMPLE = /^(double|float|int|long|short|byte|boolean|String)$/;
/**
 * Classes of the project for figures: [{ name, path, from, costume, params }]. `params`: what one of them needs to be made,
 * [{ name, kind: "number" | "text" | "boolean" }], or null if that is more than numbers and texts.
 */
export const spritesOf = files => {
  const classes = classesOf(files);
  return [...classes.values()].filter(c => rootOf(classes, c.name) === "Sprite" && !new RegExp(`\\babstract\\s+class\\s+${c.name}\\b`).test(c.code)).map(c => {
    const canUse = k => k.types.every(t => SIMPLE.test(t)), made = c.constructors.toSorted((a, b) => canUse(b) - canUse(a) || a.params.length - b.params.length)[0] ?? { params: [], types: [] };
    return { name: c.name, path: c.path, from: c.from, costume: build(classes, c.name, made.params.map(() => null)).costumes[0] ?? null, params: canUse(made) ? made.params.map((name, i) => ({ name, kind: NUMBERS.test(made.types[i]) ? "number" : made.types[i] === "String" ? "text" : "boolean" })) : null };
  });
};

/**
 * The stage in this class: { name, path, width, height, color, backdrop, backdrops, figures }; `backdrop` is the one it starts with. A figure: { name, type, x, y, size, direction, … }
 * with values { value, at?, isCode? }; `at` is the literal in the code, `isCode` says that the program computes it.
 */
export function readStage(files, name) {
  const classes = classesOf(files), c = classes.get(name);
  if (!c) return null;
  const stage = { name, path: c.path, width: 480, height: 360, color: null, backdrop: null, backdrops: [], switched: null, colorAt: null, sounds: [], maps: [], shownLayers: null, figures: [], c, classes }, own = c.constructors[0] ?? null, variables = new Map(), list = own ? statements(c.code, own.body, own.end) : [];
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
      if (call.method === "setColor") stage.colorAt = s;
      if (call.method === "addSound" && typeof args.at(-1)?.value === "string") stage.sounds.push({ path: args.at(-1).value, name: args.length === 1 ? fileName(args[0].value) : args[0]?.value ?? null, statement: s });
      if (call.method === "setColor") stage.color = args.length === 3 && args.every(a => typeof a?.value === "number") ? `rgb(${args.map(a => a.value).join(" ")})` : typeof args[0]?.value === "string" ? args[0].value : stage.color;
      if (call.method === "switchBackdrop" && call.args.length === 1) stage.switched = { name: typeof args[0]?.value === "string" ? args[0].value : null, at: call.args[0], statement: s };
      if (call.method === "addBackdrop") {
        const path = args.length === 1 ? args[0] : args[1];
        if (typeof path?.value === "string") stage.backdrops.push({ path: path.value, name: args.length === 1 ? fileName(path.value) : args[0]?.value, isStretched: args[2]?.value === true, statement: s });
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
  for (const m of c.code.slice(c.from, c.to).matchAll(/\bnew\s+TiledMap\s*\(/g)) {
    const from = c.from + m.index + m[0].length, path = parts(c.code, from, closing(c.code, from - 1))[0], found = path && valueOf(c, path, null);
    if (typeof found?.value === "string") stage.maps.push(found.value);
  }
  const shown = [...c.code.slice(c.from, c.to).matchAll(/\.\s*showLayer\s*\(/g)].map(m => {
    const from = c.from + m.index + m[0].length, name = parts(c.code, from, closing(c.code, from - 1))[0];
    return name ? valueOf(c, name, null)?.value : null;
  });
  if (shown.length && shown.every(n => typeof n === "string")) stage.shownLayers = shown;
  stage.backdrop = stage.backdrops.find(b => b.name !== null && b.name === stage.switched?.name) ?? stage.backdrops[0] ?? null;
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
  const method = { position: "setPosition", size: "setSize", direction: "setDirection" }[key];
  return tell(stage, f, on => `${on}.${method}(${values.join(", ")});`);
}
/** Shows or hides a figure. */
export function setVisible(stage, f, isVisible) {
  const { c } = stage, word = isVisible ? "show" : "hide", last = f.calls.findLast(s => /\.\s*(?:hide|show)\s*\(\s*\)\s*;$/.test(c.code.slice(s.from, s.to)));
  if (last) return [{ path: c.path, from: last.from, to: last.to, insert: c.text.slice(last.from, last.to).replace(/(?:hide|show)(\s*\(\s*\)\s*;)$/, word + "$1") }];
  return tell(stage, f, on => `${on}.${word}();`);
}
/** Lets a figure call a method with these arguments: in place of the last call of it on the stage, or as a new one. */
export function say(stage, f, method, args) {
  const { c } = stage, last = f.calls.findLast(s => callOf(c, s)?.method === method);
  if (last) {
    const open = c.code.indexOf("(", last.from), close = closing(c.code, open);
    return [{ path: c.path, from: open + 1, to: close, insert: args }];
  }
  return tell(stage, f, on => `${on}.${method}(${args});`);
}
/** The words, the width or the look of a text. */
export function changeText(stage, f, key, value) {
  const { c } = stage, i = { text: 0, width: 3, style: 4 }[key], arg = f.made.type === "Text" && c && parts(c.code, c.code.indexOf("(", f.made.from) + 1, f.made.to - 1), java = key === "text" ? JSON.stringify(value) : key === "style" ? `TextStyle.${value}` : String(value);
  const method = { text: "showText", width: "setWidth", style: "setStyle" }[key], isSaid = f.calls.some(s => callOf(c, s)?.method === method);
  if (!isSaid && arg?.[i] && valueOf(c, arg[i], null)) return [{ path: c.path, from: arg[i].from, to: arg[i].to, insert: java }];
  return say(stage, f, method, java);
}
/** A new text on the stage. */
export function addText(stage, words, x, y) {
  const { figures } = stage;
  return put(stage, "Text", `new Text(${JSON.stringify(words)}, ${Math.round(x)}, ${Math.round(y)}, 200)`, () => [], figures.length > 0 && figures.every(f => !f.field));
}
/** Another name for the variable of a figure; null if the name is taken or other files may use it. */
export function rename(stage, f, name) {
  const { c, classes } = stage;
  if (f.name === null || !/^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(name) || lower(name) !== name && lower(name).endsWith("_") || new RegExp(`(?<![\\p{L}\\p{N}_$])${name.replaceAll("$", "\\$")}(?![\\p{L}\\p{N}_$])`, "u").test(c.code)) return null;
  if ([...classes.values()].some(k => k.path !== c.path && new RegExp(`\\.\\s*${f.name}\\b`).test(k.code))) return null;
  return [...c.code.slice(c.from, c.to).matchAll(new RegExp(`(?<![\\w$])${f.name}(?![\\w$]|\\s*\\()`, "g"))].map(m => ({ path: c.path, from: c.from + m.index, to: c.from + m.index + f.name.length, insert: name }));
}
/** The colour behind the backdrops, [r, g, b], or null for none. */
export function setColor(stage, rgb) {
  const { c, colorAt } = stage;
  if (!rgb) return colorAt ? [{ path: c.path, ...lines(c.text, colorAt), insert: "" }] : [];
  const code = `this.setColor(${rgb.join(", ")});`;
  return colorAt ? [{ path: c.path, from: colorAt.from, to: colorAt.to, insert: code }] : [atBegin(stage, code)];
}
/** A statement before all others of the constructor. */
function atBegin(stage, code) {
  const { c } = stage, k = c.constructors[0];
  if (!k) return inConstructor(stage, [code]);
  const list = statements(c.code, k.body, k.end), first = list[0] && /^(super|this)\s*\(/.test(c.code.slice(list[0].from)) ? list[0].to : k.body, { member, statement } = indents(stage);
  return { path: c.path, from: first, to: first, insert: `\n${statement}${code}${list.length || c.text.slice(first, k.end).includes("\n") ? "" : `\n${member}`}` };
}
/** Changes the places of two statements. */
const swapped = (c, a, b) => [{ path: c.path, from: a.from, to: a.to, insert: c.text.slice(b.from, b.to) }, { path: c.path, from: b.from, to: b.to, insert: c.text.slice(a.from, a.to) }].sort((x, y) => x.from - y.from);
export function moveBackdrop(stage, b, by) {
  const other = stage.backdrops[stage.backdrops.indexOf(b) + by];
  return other ? swapped(stage.c, b.statement, other.statement) : [];
}
/** Whether a backdrop fills the stage. */
export function stretchBackdrop(stage, b, isStretched) {
  if (b.name === null) return null;
  return [{ path: stage.c.path, from: b.statement.from, to: b.statement.to, insert: `this.addBackdrop(${JSON.stringify(b.name)}, ${JSON.stringify(b.path)}${isStretched ? ", true" : ""});` }];
}

/** Loads a map of the editor Tiled in a stage and shows its layers; null if the stage has it. */
export function showMap(stage, path, layers) {
  const { c } = stage, imports = [...c.code.matchAll(/^\s*import\s+([\w.*]+)\s*;/gm)], has = name => imports.some(m => m[1] === `org.openpatch.scratch.${name}` || m[1] === `org.openpatch.scratch.${name.replace(/\w+$/, "*")}`);
  if (stage.maps.includes(path)) return null;
  let name = "map";
  for (let i = 2; new RegExp(`\\b${name}\\b`).test(c.code); i++) name = "map" + i;
  const wanted = ["tiled.TiledMap", ...layers.length ? ["Layer"] : []].filter(n => !has(n)).map(n => `import org.openpatch.scratch.${n};`), last = imports.at(-1), at = last ? last.index + last[0].length : /^\s*package\s+[\w.]+\s*;/m.exec(c.code)?.[0].length ?? 0;
  return [...wanted.length ? [{ path: c.path, from: at, to: at, insert: (at ? "\n" : "") + wanted.join("\n") + (at ? "" : "\n") }] : [],
    inConstructor(stage, [`TiledMap ${name} = new TiledMap(${JSON.stringify(path)}, this);`, ...layers.map(l => `${name}.showLayer(${JSON.stringify(l)}, Layer.BACKGROUND);`)])];
}

// ---- costumes and sounds of a class

/** { name, path, costumes: [{ name, path, part, statement, isMany }], sounds: [{ name, path, statement }] } of a figure or a stage, from its constructor. */
export function assetsOf(files, name) {
  const classes = classesOf(files), c = classes.get(name), found = { name, path: c?.path, costumes: [], sounds: [], c, classes }, k = c?.constructors[0];
  if (!c) return null;
  for (const statement of k ? statements(c.code, k.body, k.end) : []) {
    const call = callOf(c, statement), args = call && !call.on ? call.args.map(a => valueOf(c, a, null)?.value) : null, path = args?.length === 1 ? args[0] : args?.[1];
    if (!args || typeof path !== "string") continue;
    const own = args.length === 1 ? fileName(path) : args[0];
    if (call.method === "addCostume") found.costumes.push({ name: own, path, part: args.length === 6 && args.slice(2).every(Number.isFinite) ? args.slice(2) : null, statement });
    else if (call.method === "addCostumes" || call.method === "addAnimation") found.costumes.push({ name: own, path: path.replace("%d", String(args.length === 4 ? args[2] : 1)), part: path.includes("%d") ? null : [0, 0, args[2] ?? 32, args[3] ?? 32], statement, isMany: true });
    else if (call.method === "addSound") found.sounds.push({ name: own, path, statement });
  }
  return found;
}
/** One more costume or sound; `kind`: "costume" or "sound". */
export function addAsset(assets, kind, path) {
  const { c } = assets, list = kind === "sound" ? assets.sounds : assets.costumes, plain = fileName(path);
  let name = plain;
  for (let i = 2; list.some(a => a.name === name); i++) name = plain + i;
  const line = `this.${kind === "sound" ? "addSound" : "addCostume"}(${name === path ? "" : JSON.stringify(name) + ", "}${JSON.stringify(path)});`, last = (list.at(-1) ?? [...assets.costumes, ...assets.sounds].at(-1))?.statement;
  if (last) return [{ path: c.path, from: behind(c.text, last.to), to: behind(c.text, last.to), insert: `\n${indentAt(c.text, last.from)}${line}` }];
  return [atBegin({ c, figures: [], backdrops: [], switched: null }, line)];
}
export const moveAsset = (assets, list, i, by) => list[i + by] ? swapped(assets.c, list[i].statement, list[i + by].statement) : [];
/** Whether code names it: then it cannot simply go or be called something else. */
const isNamed = ({ c, classes }, asset) => [...new Map([...classes.values()].map(k => [k.path, k])).values()].some(k => [...k.text.matchAll(/"(?:\\.|[^"\\\n])*"/g)].some(m => m[0] === JSON.stringify(asset.name) && k.code[m.index] === '"' && !(k.path === c.path && m.index >= asset.statement.from && m.index < asset.statement.to)));
export const removeAsset = (assets, asset) => isNamed(assets, asset) ? null : [{ path: assets.c.path, ...lines(assets.c.text, asset.statement), insert: "" }];
/** Another name, also where the class itself uses it. */
export function renameAsset({ c }, asset, name) {
  const old = JSON.stringify(asset.name), found = [...c.text.slice(c.from, c.to).matchAll(/"(?:\\.|[^"\\\n])*"/g)].map(m => ({ at: c.from + m.index, text: m[0] })).filter(m => m.text === old && c.code[m.at] === '"'), { from, to } = asset.statement, own = found.filter(m => m.at >= from && m.at < to);
  const args = parts(c.code, c.code.indexOf("(", from) + 1, closing(c.code, c.code.indexOf("(", from)));
  const others = found.filter(m => !own.includes(m) && /\b(switchCostume|isCostume|playSound|stopSound|playAnimation|isAnimationPlayed|getCurrentCostumeName\(\)\s*\.\s*equals)\s*\(\s*$/.test(c.code.slice(c.from, m.at)));
  return [args.length === 1 ? { from: args[0].from, to: args[0].from, insert: JSON.stringify(name) + ", " } : { from: args[0].from, to: args[0].to, insert: JSON.stringify(name) }, ...others.map(m => ({ from: m.at, to: m.at + old.length, insert: JSON.stringify(name) }))].map(e => ({ path: c.path, ...e })).sort((a, b) => a.from - b.from);
}

// ---- the window, and with which stage the program begins

/** { path, width, height, sizeAt, first, firstAt, isPixelArt, isDebug, … }: what the code says that makes the window; null if there is none in plain numbers. */
export function windowOf(files) {
  for (const [path, text] of Object.entries(files)) {
    if (!path.endsWith(".java")) continue;
    const code = mask(text), made = /\bnew\s+Window\s*\(\s*(\d+)\s*,\s*(\d+)\s*(?=[,)])/.exec(code);
    if (!made) continue;
    const numbers = made.index + made[0].indexOf(made[1]), first = /\.\s*setStage\s*\(\s*new\s+(\w+)\s*\(\s*\)/.exec(code.slice(made.index)), start = Math.max(code.lastIndexOf(";", made.index), code.lastIndexOf("{", made.index), code.lastIndexOf("}", made.index)) + 1;
    const at = start + /^\s*/.exec(code.slice(start))[0].length, end = code.indexOf(";", made.index) + 1, call = word => {
      const m = new RegExp(`\\bWindow\\s*\\.\\s*${word}\\s*\\([^;]*;`).exec(code);
      return m ? { from: m.index, to: m.index + m[0].length } : null;
    };
    const debug = /\b(\w+|getInstance\s*\(\s*\))\s*\.\s*setDebug\s*\(\s*(true|false)\s*\)\s*;/.exec(code), variable = /\b(\w+)\s*=\s*$/.exec(code.slice(start, made.index))?.[1] ?? null;
    return {
      path, text, code, width: Number(made[1]), height: Number(made[2]), sizeAt: { from: numbers, to: made.index + made[0].length }, first: first?.[1] ?? null, firstAt: first ? made.index + first.index + first[0].lastIndexOf(first[1]) : null,
      pixelArt: call("usePixelArt"), debug: debug?.[2] === "true" ? { from: code.lastIndexOf(";", debug.index) + 1, to: debug.index + debug[0].length } : null, isDebugSaid: !!debug, debugAt: debug ? { from: debug.index + debug[0].search(/true|false/), to: debug.index + debug[0].search(/true|false/) + debug[2].length } : null, at, end, variable,
    };
  }
  return null;
}
/** `wanted`: { width, height, isPixelArt, isDebug } */
export function changeWindow(w, wanted) {
  const { path, text } = w, found = [], indent = indentAt(text, w.at);
  if (wanted.isPixelArt && !w.pixelArt) found.push({ from: w.at, to: w.at, insert: `Window.usePixelArt();\n${indent}` });
  if (!wanted.isPixelArt && w.pixelArt) found.push({ ...lines(text, w.pixelArt), insert: "" });
  if (wanted.width !== w.width || wanted.height !== w.height) found.push({ ...w.sizeAt, insert: `${wanted.width}, ${wanted.height}` });
  if (wanted.isDebug !== !!w.debug) {
    if (w.debugAt) found.push({ ...w.debugAt, insert: String(wanted.isDebug) });
    else found.push({ from: behind(text, w.end), to: behind(text, w.end), insert: `\n${indent}${w.variable ?? "Window.getInstance()"}.setDebug(true);` });
  }
  return found.map(f => ({ path, ...f })).sort((a, b) => a.from - b.from);
}
/** The program begins with this stage. */
export const beginWith = (w, name) => w?.firstAt ? [{ path: w.path, from: w.firstAt, to: w.firstAt + w.first.length, insert: name }] : null;
/** The class of a new stage: { path, name, text }. */
export function newStage(files, name, folder, like = null) {
  const c = like && classesOf(files).get(like), pkg = Object.entries(files).find(([p]) => p.startsWith(folder) && !p.slice(folder.length).includes("/"))?.[1].match(/^\s*package\s+[\w.]+\s*;/m)?.[0].trim();
  const text = c ? c.text.replace(/\w+/g, (word, at) => word === like && c.code.startsWith(word, at) ? name : word) : `${pkg ? pkg + "\n\n" : ""}import org.openpatch.scratch.*;\n\npublic class ${name} extends Stage {\n  public ${name}() {\n  }\n}\n`;
  return { name, path: `${folder}${name}.java`, text };
}
/** Files that name a class, without its own. */
export const usersOf = (files, name, own) => Object.entries(files).filter(([p, t]) => p !== own && p.endsWith(".java") && new RegExp(`\\b${name}\\b`).test(mask(t))).map(([p]) => p);

/** One more call for a figure. */
function tell(stage, f, call) {
  const { c } = stage;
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
    const rest = c.code.slice(c.from, c.to).split("");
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
    return after ? { path: c.path, from: behind(c.text, after.to), to: behind(c.text, after.to), insert: `\n\n${member}public ${c.name}() {\n${text}\n${member}}` } : { path: c.path, from: c.from, to: c.from, insert: `\n${member}public ${c.name}() {\n${text}\n${member}}${/^\s*\n\s*$/.test(c.text.slice(c.from, c.to)) ? "" : "\n"}` };
  }
  const last = figures.map(f => f.calls.reduce((a, b) => a.to > b.to ? a : b, f.add)).sort((a, b) => a.to - b.to).at(-1) ?? behindBackdrops(stage);
  if (last) return { path: c.path, from: behind(c.text, last.to), to: behind(c.text, last.to), insert: "\n" + text };
  const list = statements(c.code, k.body, k.end), first = list[0] && /^(super|this)\s*\(/.test(c.code.slice(list[0].from)) ? list[0].to : k.body;
  return { path: c.path, from: first, to: first, insert: `\n${text}${list.length || c.text.slice(first, k.end).includes("\n") ? "" : `\n${member}`}` };
}

/** `calls(on)`: what is said to the new figure before it is added. */
function put(stage, type, made, calls, isLocal) {
  const { c } = stage, name = freeName(stage, lower(type)), { member } = indents(stage);
  if (isLocal) return [inConstructor(stage, [`${type} ${name} = ${made};`, ...calls(name), `this.add(${name});`])];
  const into = inConstructor(stage, [...calls(`this.${name}`), `this.add(this.${name});`]), field = `private ${type} ${name} = ${made};`, last = c.fields.at(-1);
  if (last && behind(c.text, last.to) === into.from) return [{ ...into, insert: `\n${member}${field}${into.insert}` }];
  if (last) return [{ path: c.path, from: behind(c.text, last.to), to: behind(c.text, last.to), insert: `\n${member}${field}` }, into];
  if (into.from === c.from) return [{ ...into, insert: `\n${member}${field}\n${into.insert}` }];
  return [{ path: c.path, from: c.from, to: c.from, insert: `\n${member}${field}\n` }, into];
}
/** Puts a new figure of a class on the stage. `args`: Java for its constructor; `isPlaced`: they already say where. */
export function add(stage, type, x = 0, y = 0, args = [], isPlaced = false) {
  const { figures } = stage;
  // as the others are made: in fields or in variables of the constructor
  return put(stage, type, `new ${type}(${args.join(", ")})`, on => !isPlaced && (x || y) ? [`${on}.setPosition(${Math.round(x)}, ${Math.round(y)});`] : [], figures.length > 0 && figures.every(f => !f.field));
}
/** Another figure like this one, a little beside it. */
export function copy(stage, f) {
  const { c } = stage, { made, x, y } = f, isKnown = !x.isCode && !y.isCode, at = [Math.round(x.value + 20), Math.round(y.value - 20)], isInside = v => v.at?.path === c.path && v.at.from >= made.from && v.at.to <= made.to;
  let text = c.text.slice(made.from, made.to), calls = f.calls.map(s => c.text.slice(s.from, s.to));
  const isPlaced = isKnown && isInside(x) && isInside(y);
  if (isPlaced) text = changed(text, [{ ...x.at, insert: at[0] }, { ...y.at, insert: at[1] }].map(r => ({ from: r.from - made.from, to: r.to - made.from, insert: String(r.insert) })));
  else if (isKnown) calls = calls.filter(t => !/^[^(]*\.\s*set(Position|X|Y)\s*\(/.test(t));
  return put(stage, f.type, text, on => [...calls.map(t => t.replace(/^(?:this\s*\.\s*)?\w+/, on)), ...isKnown && !isPlaced ? [`${on}.setPosition(${at.join(", ")});`] : []], !f.field || !!f.statement);
}

/** The last statement about backdrops. */
const behindBackdrops = ({ backdrops, switched }) => [...backdrops.map(b => b.statement), ...switched ? [switched.statement] : []].sort((a, b) => a.to - b.to).at(-1);
/** One more backdrop, which is shown from now on: a file or the name of a bundled picture. */
export function addBackdrop(stage, path) {
  const { c, backdrops, switched } = stage, plain = fileName(path);
  let name = plain;
  for (let i = 2; backdrops.some(b => b.name === name); i++) name = plain + i;
  const line = `this.addBackdrop(${name === path ? "" : JSON.stringify(name) + ", "}${JSON.stringify(path)});`;
  if (backdrops.length) {
    const last = backdrops.at(-1).statement, indent = "\n" + indentAt(c.text, last.from), into = { path: c.path, from: behind(c.text, last.to), to: behind(c.text, last.to), insert: indent + line };
    if (!switched) return [{ ...into, insert: into.insert + `${indent}this.switchBackdrop(${JSON.stringify(name)});` }];
    return switched.name === null ? [into] : [into, { path: c.path, from: switched.at.from, to: switched.at.to, insert: JSON.stringify(name) }];
  }
  const k = c.constructors[0];
  if (!k) return [inConstructor(stage, [line])];
  const list = statements(c.code, k.body, k.end), first = list[0] && /^(super|this)\s*\(/.test(c.code.slice(list[0].from)) ? list[0].to : k.body, { member, statement } = indents(stage);
  return [{ path: c.path, from: first, to: first, insert: `\n${statement}${line}${list.length || c.text.slice(first, k.end).includes("\n") ? "" : `\n${member}`}` }];
}
/** Lets the stage begin with one of its backdrops. */
export function pickBackdrop(stage, b) {
  const { c, backdrops, switched } = stage;
  if (b === stage.backdrop && switched?.name !== null) return [];
  if (b.name === null || switched?.name === null) return null;
  if (switched) return [{ path: c.path, from: switched.at.from, to: switched.at.to, insert: JSON.stringify(b.name) }];
  const last = backdrops.at(-1).statement;
  return [{ path: c.path, from: behind(c.text, last.to), to: behind(c.text, last.to), insert: `\n${indentAt(c.text, last.from)}this.switchBackdrop(${JSON.stringify(b.name)});` }];
}
/** Takes a backdrop away; null if other code switches to it. */
export function removeBackdrop(stage, b) {
  const { c, classes, switched } = stage, isShown = switched && switched.name === b.name, literal = JSON.stringify(b.name);
  for (const k of new Map([...classes.values()].map(k => [k.path, k])).values()) for (const m of k.text.matchAll(/\bswitchBackdrop\s*\(\s*("(?:\\.|[^"\\])*")/g)) {
    if (m[1] === literal && k.code.startsWith("switchBackdrop", m.index) && !(isShown && k.path === c.path && m.index >= switched.statement.from && m.index < switched.statement.to)) return null;
  }
  return [b.statement, ...isShown ? [switched.statement] : []].map(r => ({ path: c.path, ...lines(c.text, r), insert: "" }));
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

// ---- what a picture means for a sprite: animations, costumes, hitbox, rotation centre, nine-slice

/** All calls of a method for the sprite itself, also in lambdas and conditions: [{ args, open, close }]. */
const callsIn = (c, method) => {
  const found = [];
  for (const m of c.code.slice(c.from, c.to).matchAll(new RegExp(`(?<![\\w.])(?:this\\s*\\.\\s*)?${method}\\s*\\(`, "g"))) {
    const open = c.from + m.index + m[0].length - 1, close = closing(c.code, open);
    found.push({ from: c.from + m.index, args: parts(c.code, open + 1, close), open, close });
  }
  return found;
};
const textsIn = c => [...c.text.slice(c.from, c.to).matchAll(/"(?:\\.|[^"\\\n])*"/g)].map(m => { try { return JSON.parse(m[0]); } catch { return null; } });
/** "walk3.png" → { pattern: "walk%d.png", number: 3 }; null if there is no number. */
export function patternOf(path) {
  const m = /^(.*?)(\d+)(\.[^./]+)$/.exec(path);
  return m && !/^0\d/.test(m[2]) ? { pattern: `${m[1]}%d${m[3]}`, number: Number(m[2]) } : null;
}
/**
 * The classes for figures, and what they do with a picture:
 * [{ name, path, isUsing, seconds, animations, hitbox, center, slice }]. `seconds`: how long a frame is shown. An animation: { name, width, height, frames } from tiles
 * of the picture, or { name, pattern, first, last } from numbered files. `hitbox`: [[x, y]], `center`: [x, y], `slice`: [top, right, bottom, left], each null if not told in plain numbers.
 */
export function animationsOf(files, picture) {
  const classes = classesOf(files), pattern = patternOf(picture)?.pattern;
  return [...classes.values()].filter(c => rootOf(classes, c.name) === "Sprite").map(c => {
    const numbers = (method, n) => callsIn(c, method).filter(s => s.args.length === n).map(s => s.args.map(a => valueOf(c, a, null))).findLast(v => v.every(a => typeof a?.value === "number")) ?? null;
    const seconds = numbers("setAnimationInterval", 1)?.[0] ?? null;
    const animations = callsIn(c, "addAnimation").flatMap(s => {
      const [name, path, ...rest] = s.args.map(a => valueOf(c, a, null)?.value), [width, height, ...frames] = rest;
      if (typeof name !== "string" || !rest.length || !rest.every(n => Number.isInteger(n) && n >= 0)) return [];
      if (path === picture && frames.length && width && height) return [{ name, width, height, frames, call: s }];
      return path === pattern && pattern && rest.length < 3 ? [{ name, pattern, first: rest.length === 2 ? rest[0] : 1, last: rest.at(-1), call: s }] : [];
    });
    const corners = callsIn(c, "setHitbox").map(s => /^\s*new\s+Polygon\s*\(\s*new\s+double\s*\[\s*\]\s*\{([^}]*)\}\s*,\s*new\s+double\s*\[\s*\]\s*\{([^}]*)\}\s*\)\s*$/.exec(c.code.slice(s.open + 1, s.close))?.slice(1).map(l => l.split(",").map(Number))).at(-1) ?? null;
    // a rectangle counts from the top left corner here
    const box = /^\s*new\s+Rectangle\s*\(([^()]*)\)\s*$/.exec(callsIn(c, "setHitbox").map(s => c.code.slice(s.open + 1, s.close)).at(-1) ?? "")?.[1].split(",").map(Number), isBox = box?.length === 4 && box.every(Number.isFinite), [bx, by, bw, bh] = box ?? [];
    const cells = callsIn(c, "addCostume").map(s => s.args.map(a => valueOf(c, a, null)?.value)).filter(a => a.length === 6 && a[1] === picture && a.slice(2).every(Number.isFinite)).map(a => a.slice(2));
    const texts = textsIn(c), isUsing = texts.includes(picture) || !!pattern && texts.includes(pattern) || texts.some(t => t && !t.includes("/") && t === fileName(picture));
    return {
      name: c.name, path: c.path, isUsing, seconds: seconds?.value ?? null, secondsAt: seconds?.at ?? null, animations, c,
      cells, isHitboxElse: callsIn(c, "setHitbox").length > 0 && !corners && !isBox,
      hitbox: isBox ? [[bx, by], [bx + bw, by], [bx + bw, by + bh], [bx, by + bh]] : corners && corners[0].length === corners[1].length && corners.flat().every(Number.isFinite) ? corners[0].map((x, i) => [x, corners[1][i]]) : null,
      center: numbers("setRotationCenter", 2)?.map(v => v.value) ?? null, slice: numbers("setNineSlice", 4)?.map(v => v.value) ?? null,
    };
  });
}

/** Takes the last call of a method out of a class; null if it is more than a statement of its own. */
export function removeCall({ c }, method) {
  const old = callsIn(c, method).at(-1), end = old && /^\s*;/.exec(c.code.slice(old.close + 1));
  return end && /[;{}]\s*$/.test(c.code.slice(0, old.from)) ? [{ path: c.path, ...lines(c.text, { from: old.from, to: old.close + 1 + end[0].length }), insert: "" }] : null;
}
/** Image pixels per costume pixel, as the name of a picture says: 2 for "hero@2x.png". */
export const densityOf = path => Number(/@(\d+(?:\.\d+)?)x\.\w+$/.exec(path)?.[1]) || 1;

/** Statements in the constructor of a class, behind those that add pictures. */
function forSprite({ c }, code) {
  const k = c.constructors[0], last = k && statements(c.code, k.body, k.end).findLast(s => /^add(Costumes?|Animation)$/.test(callOf(c, s)?.method ?? ""));
  return inConstructor({ c, figures: [], backdrops: last ? [{ statement: last }] : [], switched: null }, code);
}
/** The arguments of an animation as Java. */
const animationArguments = a => [JSON.stringify(a.name), ...a.pattern ? [JSON.stringify(a.pattern), ...a.first === 1 ? [] : [a.first], a.last] : [JSON.stringify(a.picture), a.width, a.height, ...a.frames]].join(", ");
/** Java for an animation and its speed, to copy. */
export const animationCode = a => `this.addAnimation(${animationArguments(a)});\nthis.setAnimationInterval(${a.seconds});`;
/** Writes an animation into a class of `animationsOf`: over `old`, one of its animations, or as a new one. */
export function writeAnimation(owner, old, animation) {
  const { c, seconds, secondsAt } = owner, { seconds: wanted } = animation, path = c.path, found = [], speed = `this.setAnimationInterval(${wanted});`;
  if (secondsAt && seconds !== wanted) found.push({ path, from: secondsAt.from, to: secondsAt.to, insert: String(wanted) });
  if (old) {
    const { open, close } = old.call, end = c.code.indexOf(";", close) + 1;
    found.push({ path, from: open + 1, to: close, insert: animationArguments(animation) });
    if (!secondsAt) found.push({ path, from: behind(c.text, end), to: behind(c.text, end), insert: `\n${indentAt(c.text, open)}${speed}` });
  } else found.push(forSprite(owner, [`this.addAnimation(${animationArguments(animation)});`, ...secondsAt ? [] : [speed]]));
  return found.sort((a, b) => a.from - b.from);
}
/** Lets a sprite call a method with these arguments: in place of the call it has, or as a new one. */
export function writeCall(owner, method, args) {
  const { c } = owner, old = callsIn(c, method).at(-1);
  return [old ? { path: c.path, from: old.open + 1, to: old.close, insert: args } : forSprite(owner, [`this.${method}(${args});`])];
}
/** New statements for a sprite. */
export const writeStatements = (owner, code) => [forSprite(owner, code)];

// The names of PythonSCAD for the completion, from its own type stub: { all, methods }: [[name, signature, about]].
const plain = text => text.replace(/#.*$/gm, "").replace(/\s+/g, " ").trim();
/** The text up to the bracket that closes the one before `at`. */
function inside(text, at) {
  let depth = 1, end = at;
  for (; depth && end < text.length; end++) depth += "([{".includes(text[end]) ? 1 : ")]}".includes(text[end]) ? -1 : 0;
  return text.slice(at, end - 1);
}
/** `v: float, center: bool = None` as `v, center = None`. */
function parameters(text) {
  const list = [];
  let depth = 0, part = "";
  for (const c of plain(text)) {
    if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) depth--;
    if (c === "," && !depth) {
      list.push(part);
      part = "";
    } else part += c;
  }
  return [...list, part].map(p => p.trim()).filter(p => p && !/^(self|\*|\/)$/.test(p)).map(p => {
    const [, name, value] = /^(\*{0,2}\w+)[^=]*(?:=\s*(.*))?$/.exec(p) ?? [];
    return name && (value === undefined ? name : `${name} = ${value}`);
  }).filter(Boolean);
}
export function scadNames(stub) {
  const all = new Map(), methods = new Map(), from = stub.indexOf("class PyOpenSCAD:"), to = from + stub.slice(from).search(/\n(?=\S)/);
  for (const m of stub.matchAll(/^( {4})?def (\w+)\(/gm)) {
    const isMethod = !!m[1], at = m.index + m[0].length, list = isMethod ? methods : all;
    if (m[2][0] === "_" || isMethod && (m.index < from || m.index > to) || list.has(m[2])) continue;
    const args = inside(stub, at), about = /^\)[^\n]*:\s*\n\s*"""([^]*?)(?:\n\s*\n|""")/.exec(stub.slice(at + args.length))?.[1] ?? "";
    list.set(m[2], [m[2], `(${parameters(args).join(", ")})`, plain(about)]);
  }
  if (all.size < 80 || !methods.has("translate")) throw new Error("PythonSCAD's type stub has changed: see scripts/scad-names.mjs");
  return { all: [...all.values()], methods: [...methods.values()] };
}

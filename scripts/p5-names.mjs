// The names of p5.js for the completion, from its own type definitions: { all: [[name, signature, about, type]], vector: the same for what createVector() returns }.
import fs from "node:fs";
import path from "node:path";

const about = comment => {
  const text = comment.replace(/^\/\*\*|\*\/$/g, "").split("\n").map(l => l.replace(/^\s*\* ?/, "")).join("\n").split(/\n\s*@|\n\s*\n/)[0].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  return (/^.*?[.!?](?=\s|$)/.exec(text)?.[0] ?? text).slice(0, 200);
};
const commentBefore = (source, at) => {
  const before = source.slice(0, at).trimEnd();
  return before.endsWith("*/") ? about(before.slice(before.lastIndexOf("/**"))) : "";
};
/** `name(a: number, b?: string)` from the bracket at `open` on becomes `name(a, b?)`. */
function signature(name, source, open) {
  const list = [];
  let depth = 0, part = "";
  for (let i = open; i < source.length; i++) {
    const c = source[i];
    if ("([{<".includes(c) && depth++ === 0) continue;
    if (")]}".includes(c) || c === ">" && source[i - 1] !== "=") if (--depth === 0) break;
    if (c === "," && depth === 1) {
      list.push(part);
      part = "";
    } else part += c;
  }
  return `${name}(${[...list, part].map(p => /^\s*((?:\.\.\.)?\w+\??)/.exec(p)?.[1]).filter(Boolean).join(", ")})`;
}

export function p5Names(folder) {
  const globals = fs.readFileSync(path.join(folder, "types/global.d.ts"), "utf8"), types = fs.readFileSync(path.join(folder, "types/p5.d.ts"), "utf8"), all = new Map(), vector = new Map();
  for (const m of globals.matchAll(/^function (\w+)\(/gm)) if (!all.has(m[1])) all.set(m[1], [m[1], signature(m[1], globals, m.index + m[0].length - 1), commentBefore(globals, m.index), "function"]);
  for (const m of globals.matchAll(/^(\w+): typeof P5\.\w+;/gm)) if (!all.has(m[1])) all.set(m[1], [m[1], m[1], commentBefore(globals, m.index), /^[A-Z0-9_]+$/.test(m[1]) ? "constant" : "variable"]);
  const from = types.indexOf("  class Vector {"), to = types.indexOf("\n  }\n", from);
  for (const m of types.slice(from, to).matchAll(/^ {2,4}(?:readonly )?(\w+)\??([(:])/gm)) {
    const at = from + m.index;
    if (m[1] !== "constructor" && !vector.has(m[1])) vector.set(m[1], [m[1], m[2] === "(" ? signature(m[1], types, at + m[0].length - 1) : m[1], commentBefore(types, at), m[2] === "(" ? "method" : "property"]);
  }
  // the words of the graphics card's language are for few
  const found = { all: [...all.values()].filter(n => !/^GLSL|shader hook/i.test(n[2]) && !/shader hook/i.test(n[2])), vector: [...vector.values()] };
  if (found.all.length < 300 || !vector.has("add")) throw new Error("p5's type definitions have changed: see scripts/p5-names.mjs");
  return found;
}

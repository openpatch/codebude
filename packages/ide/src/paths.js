// Completes file paths inside strings: addCostume("bee", "pictures/bee.png").
import { syntaxTree } from "@codemirror/language";
import { kindOf, relativePath, shortName } from "./files.js";

const ASKS_FOR_FILE = /(costume|backdrop|sound|image|picture|shape|bgpic|sprite|texture|icon|file|path|font|shader|map|tile|load|read|csv|imread|write|open|scanner|music|audio|animation|sheet|of)\w*$/i;
const WANTED = { sound: /sound|music|audio/i, image: /costume|backdrop|image|picture|sprite|texture|icon|animation|sheet/i, font: /font/i, map: /map|tile/i };

/** `files()`: [{ path, detail, picture() }], paths as the program writes them. */
export function pathCompletion(files) {
  return context => {
    const string = syntaxTree(context.state).resolveInner(context.pos, -1);
    if (!/^(StringLiteral|String|FormatString)$/.test(string.name) || context.pos <= string.from) return null;
    const quote = context.state.sliceDoc(string.from, string.from + 1);
    if (quote !== '"' && quote !== "'") return null;
    const line = context.state.doc.lineAt(string.from), from = string.from + 1, typed = context.state.sliceDoc(from, context.pos);
    const text = context.state.sliceDoc(string.from, string.to), closed = text.length > 1 && text.endsWith(quote) && !text.endsWith("\\" + quote);
    if (context.pos >= string.to && closed || text.startsWith(quote.repeat(3)) || typed.includes("\\")) return null;
    // the method whose argument this is
    const before = context.state.sliceDoc(line.from, string.from);
    let depth = 0, at = before.length - 1;
    for (; at >= 0; at--) {
      if (before[at] === ")") depth++;
      else if (before[at] === "(" && depth-- === 0) break;
    }
    const method = /\w+$/.exec(before.slice(0, Math.max(0, at)))?.[0] ?? "", low = typed.toLowerCase();
    const starts = path => path.toLowerCase().startsWith(low) || shortName(path).toLowerCase().startsWith(low);
    const all = files();
    // ordinary text is left alone, unless it begins like a file
    if (!context.explicit && !(typed ? ASKS_FOR_FILE.test(method) && all.some(f => f.path.toLowerCase().includes(low)) || typed.length > 1 && all.some(f => starts(f.path)) : ASKS_FOR_FILE.test(method))) return null;
    const wanted = Object.keys(WANTED).find(k => WANTED[k].test(method));
    if (!all.length) return null;
    return {
      from, to: closed ? string.to - 1 : context.pos, validFor: /^[^"'\\]*$/,
      options: all.map(f => ({
        label: f.path, detail: f.detail, type: "file", boost: (kindOf(f.path) === wanted ? 40 : 0) + (f.detail ? -20 : 0),
        info: thumbnail(f),
      })),
    };
  };
}

const thumbnail = f => f.picture && kindOf(f.path) === "image" ? async () => {
  const url = await f.picture();
  if (!url) return null;
  const image = new Image();
  image.src = url;
  image.alt = "";
  image.className = "thumbnail";
  return image;
} : undefined;

const IN_WEB = /(?:\b(?:src|href|poster|data|action)\s*=\s*["'`]|url\(\s*["']?|\b(?:Audio|fetch|import|load[A-Z]\w*)\s*\(\s*["'`]|\bfrom\s+["']|\bimport\s+["'])([^"'`()\s]*)$/;
const IN_TYPST = /(?:#?\b(?:image|csv|json|yaml|toml|xml|read|bibliography|raw)\(\s*(?:path:\s*)?|#?\b(?:import|include)\s+)"([^"\s]*)$/;
const IN_OPENSCAD = /(?:\b(?:import|surface)\(\s*(?:file\s*=\s*)?"|\b(?:use|include)\s*<)([^"<>\s]*)$/, OPENSCAD_KINDS = [[/\b(use|include)\b/, /\.scad$/i], [/surface/, /\.(png|dat)$/i], [/import/, /\.(stl|off|3mf|svg|dxf|amf)$/i]];
const WEB_KINDS = [[/<img\b[^>]*$|url\(|\.src\s*=|loadImage/i, "image"], [/<(?:audio|source)\b[^>]*$|Audio/i, "sound"], [/<a\b[^>]*$/i, /\.html?$/i], [/<link\b[^>]*$/i, /\.css$/i], [/<script\b[^>]*$|\bfrom\b|\bimport\b/i, /\.m?js$/i]], TYPST_KINDS = [[/image/, "image"], [/csv/, /\.csv$/i], [/json/, /\.json$/i], [/bibliography/, /\.(bib|ya?ml)$/i], [/import|include/, /\.typ$/i]];
/** Files in src, href, url(), fetch() … of a web project, and in image(), csv() … of a document, as the file `from` names them. `project()`: { from, files } or null. */
export function webPathCompletion(project) {
  return context => {
    const line = context.state.doc.lineAt(context.pos), before = context.state.sliceDoc(line.from, context.pos), [pattern, kinds] = /\.typ$/i.test(project()?.from ?? "") ? [IN_TYPST, TYPST_KINDS] : /\.scad$/i.test(project()?.from ?? "") ? [IN_OPENSCAD, OPENSCAD_KINDS] : [IN_WEB, WEB_KINDS], found = pattern.exec(before), all = found && project();
    if (!all || /^(\w+:|\/\/|#)/.test(found[1])) return null;
    const wanted = kinds.find(([where]) => where.test(before.slice(0, before.length - found[1].length)))?.[1];
    const fits = path => typeof wanted === "string" ? kindOf(path) === wanted : !!wanted?.test(path);
    const files = all.files.filter(f => f.path !== all.from);
    if (!files.length) return null;
    return { from: context.pos - found[1].length, validFor: /^[^"'`()<>\s]*$/, options: files.map(f => ({ label: relativePath(all.from, f.path), type: "file", boost: fits(f.path) ? 40 : 0, info: thumbnail(f) })) };
  };
}

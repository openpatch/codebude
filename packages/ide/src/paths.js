// Completes file paths inside strings: addCostume("bee", "pictures/bee.png").
import { syntaxTree } from "@codemirror/language";
import { kindOf, shortName } from "./files.js";

const ASKS_FOR_FILE = /(costume|backdrop|sound|image|picture|sprite|texture|icon|file|path|font|shader|map|tile|load|read|write|open|scanner|music|audio|animation|sheet|of)\w*$/i;
const WANTED = { sound: /sound|music|audio/i, image: /costume|backdrop|image|picture|sprite|texture|icon|animation|sheet/i, font: /font/i, map: /map|tile/i };

/** `files()`: [{ path, detail, picture() }], paths as the program writes them. */
export function pathCompletion(files) {
  return context => {
    const string = syntaxTree(context.state).resolveInner(context.pos, -1);
    if (string.name !== "StringLiteral" || context.pos <= string.from) return null;
    const line = context.state.doc.lineAt(string.from), from = string.from + 1, typed = context.state.sliceDoc(from, context.pos);
    const text = context.state.sliceDoc(string.from, string.to), closed = text.length > 1 && text.endsWith('"') && !text.endsWith('\\"');
    if (context.pos >= string.to && closed || text.startsWith('"""') || typed.includes("\\")) return null;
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
      from, to: closed ? string.to - 1 : context.pos, validFor: /^[^"\\]*$/,
      options: all.map(f => ({
        label: f.path, detail: f.detail, type: "file", boost: (kindOf(f.path) === wanted ? 40 : 0) + (f.detail ? -20 : 0),
        info: f.picture && kindOf(f.path) === "image" ? async () => {
          const url = await f.picture();
          if (!url) return null;
          const image = new Image();
          image.src = url;
          image.alt = "";
          image.className = "thumbnail";
          return image;
        } : undefined,
      })),
    };
  };
}

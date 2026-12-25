// What the app knows about the types of projects: names, symbols, and which menu entries they have.
import { svg } from "./shell.js";

const paths = {
  java: '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16M8.5 3c-1 1.3 1 2 0 3.3M12.5 3c-1 1.3 1 2 0 3.3M4 22h13"/>',
  python: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="m7 9 3 3-3 3M13 15h4"/>',
  web: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9h18M6.5 6.5h.01M9.5 6.5h.01M10 12.5 8 14.5l2 2M14 12.5l2 2-2 2"/>',
  sql: '<ellipse cx="12" cy="5.5" rx="8" ry="2.8"/><path d="M4 5.5v13c0 1.5 3.6 2.8 8 2.8s8-1.3 8-2.8v-13M4 12c0 1.5 3.6 2.8 8 2.8s8-1.3 8-2.8"/>',
  typst: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 12.5h6M9 16.5h4"/>',
};

/** In this order everywhere. `has`: menu entries, or groups of them, that not every type has. */
export const TYPES = {
  java: { has: ["newPicture", "newSound", "newMap", "newTest", "insertPicture", "insertSound", "renameSymbol", "gameHtml", "gameZip", "libraries", "test", "pause", "debugMode"] },
  python: { has: ["newPicture", "newSound", "newTest", "renameSymbol", "test", ..."Suspending" in WebAssembly ? ["pause"] : []] },
  web: { has: ["newPicture", "newSound"] },
  sql: { has: ["database"] },
  typst: { has: ["newPicture", "pdf"] },
};
const SOME = new Set(Object.values(TYPES).flatMap(t => t.has));
/** Whether projects of this type have a menu entry. */
export const hasEntry = (type, name) => !SOME.has(name) || TYPES[type].has.includes(name);

/** The type's symbol on its colour. */
export function typeIcon(type) {
  const box = document.createElement("span");
  box.className = "type-icon";
  box.dataset.type = type;
  box.append(svg(paths[type]));
  return box;
}

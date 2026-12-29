// What the app knows about the types of projects: names, symbols, and which menu entries they have.
import { svg } from "../components/icons.js";

export const paths = {
  java: '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16M8.5 3c-1 1.3 1 2 0 3.3M12.5 3c-1 1.3 1 2 0 3.3M4 22h13"/>',
  python: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="m7 9 3 3-3 3M13 15h4"/>',
  web: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9h18M6.5 6.5h.01M9.5 6.5h.01M10 12.5 8 14.5l2 2M14 12.5l2 2-2 2"/>',
  sql: '<ellipse cx="12" cy="5.5" rx="8" ry="2.8"/><path d="M4 5.5v13c0 1.5 3.6 2.8 8 2.8s8-1.3 8-2.8v-13M4 12c0 1.5 3.6 2.8 8 2.8s8-1.3 8-2.8"/>',
  typst: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 12.5h6M9 16.5h4"/>',
  p5: '<circle cx="8" cy="15.500" r="5"/><path d="M11 4h9v9h-6M4 4l4 4M8 4 4 8"/>',
  openscad: '<path d="m12 2.500 8.500 4.700v9.600L12 21.500l-8.500-4.700V7.200zM12 12v9.500M12 12l8.500-4.800M12 12 3.500 7.200"/>',
  pythonscad: '<path d="m9 2.500 6.500 3.700v7.600L9 17.500l-6.500-3.700V6.200zM9 10v7.500M9 10l6.500-3.800M9 10 2.500 6.200"/><path d="m18 14 3.500 3.500L18 21"/>',
  ev3: '<path d="M9 2h6v3H9zM6 5h12v11H6zM9 8.500h.01M15 8.500h.01M9.500 12h5"/><circle cx="7" cy="19.500" r="2.500"/><circle cx="17" cy="19.500" r="2.500"/>',
  calliope: '<path d="M12 2l3 4h5v5l2 1-2 1v5h-5l-3 4-3-4H4v-5l-2-1 2-1V6h5z"/><path d="M9 10h.01M12 10h.01M15 10h.01M9 13h.01M12 14h.01M15 13h.01"/>',
  assembler: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M10 10h4v4h-4zM9 2.500V6M15 2.500V6M9 18v3.500M15 18v3.500M2.500 9H6M2.500 15H6M18 9h3.500M18 15h3.500"/>',
  blockflow: '<path d="M4 5h4l1.500 1.500h2L13 5h7v6h-7l-1.500 1.500h-2L8 11H4zM4 11v8h4l1.500 1.500h2L13 19h4v-8"/>',
};

/** In this order everywhere. `has`: menu entries, or groups of them, that not every type has. */
export const TYPES = {
  java: { has: ["assetLibrary", "newPicture", "newSound", "newMap", "newTest", "insertPicture", "insertSound", "renameSymbol", "gameHtml", "gameZip", "libraries", "test", "pause", "debugMode"] },
  python: { has: ["assetLibrary", "newPicture", "newSound", "newTest", "renameSymbol", "test", ..."Suspending" in WebAssembly ? ["pause"] : []] },
  web: { has: ["assetLibrary", "newPicture", "newDrawing", "newSound"] },
  p5: { has: ["assetLibrary", "newPicture", "newDrawing", "newSound"] },
  sql: { has: ["assetLibrary"] },
  typst: { has: ["assetLibrary", "newPicture", "newDrawing"] },
  openscad: { has: ["assetLibrary"] },
  pythonscad: { has: ["assetLibrary"] },
  ev3: { has: [] },
  calliope: { has: [] },
  blockflow: { has: ["newPicture", "newDrawing", "newSound"] },
  assembler: { has: ["renameSymbol", "pause"] },
};
const SOME = new Set(Object.values(TYPES).flatMap(t => t.has));
/** Whether projects of this type have a menu entry. */
export const hasEntry = (type, name) => !SOME.has(name) || TYPES[type].has.includes(name);

/** The type of a project with these libraries: the same rule as the IDE's types.js, but against the list above, so that a page need not load the IDE for it. */
export const typeOfLibraries = libraries => (libraries ?? []).find(l => l !== "java" && Object.hasOwn(TYPES, l)) ?? "java";

export const hasSprites = libraries => typeOfLibraries(libraries) === "blockflow";
/** The tutorial of a project, which is shown as a card. */
export const isTutorial = path => /^tutorial(\.(de|en))?\.md$/i.test(path);
/** In a project with sprites: a file of the folder asset-library/, a collection of costumes, sounds and sprites to choose from. */
export const isCollected = path => /^asset-library\/[^/]+\/./i.test(path);

/** The type's symbol on its colour. */
export function typeIcon(type) {
  const box = document.createElement("span");
  box.className = "type-icon";
  box.dataset.type = type;
  box.append(svg(paths[type]));
  return box;
}

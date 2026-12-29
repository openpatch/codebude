// Archives and folders as projects.
import { isText, toText, unzip } from "./files.js";
import { withoutPage } from "./p5.js";
import { typeOfFiles } from "./types.js";

/** The files in a ZIP archive as a project, or null if there is no program in it. `type`: see `toProject`. */
export async function readProject(file, type = null) {
  try {
    return toProject(await unzip(new Uint8Array(await file.arrayBuffer())), type);
  } catch (e) {
    console.warn("Codebude:", e);
    return null;
  }
}

/** Files with their bytes, [[path, Uint8Array]], as a project; null if there is no program among them. A project that is not Java says so with `libraries`: ["web"], ["python"], ["sql"] or ["typst"]. `type`: the type that is preferred. */
export function toProject(files, type = null) {
  const found = projectFiles(files), isPlain = ([path]) => isText(path), texts = Object.fromEntries(found.filter(isPlain).map(([path, bytes]) => [path, toText(bytes)]));
  // a sketch: its page is made by the IDE, or loads p5.js
  if (withoutPage(texts) || !type && "sketch.js" in texts && /\bp5(\.min)?\.js\b/.test(texts["index.html"] ?? "")) type ??= "p5";
  if (!type && Object.entries(texts).some(([p, t]) => /\.py$/i.test(p) && /^\s*(?:from|import)\s+(?:open|python)scad\b/m.test(t))) type = "pythonscad";
  const is = typeOfFiles([...Object.keys(texts), ...found.filter(f => !isPlain(f)).map(f => f[0])], type);
  if (!is) return null;
  return { ...is === "java" ? {} : { libraries: [is] }, files: texts, assets: Object.fromEntries(found.filter(f => !isPlain(f))) };
}

/** The project in an archive, whether it comes from Codebude, BlueJ, Maven or a folder that was packed. */
function projectFiles(files) {
  files = files.filter(([path]) => !/(^|\/)(\.|__MACOSX\/|node_modules\/|target\/|build\/|bin\/)|\.(class|ctxt|bluej|iml)$/.test(path));
  const top = files[0]?.[0].split("/")[0] + "/";
  if (files.length && files.every(([path]) => path.startsWith(top)) && top !== "src/") files = files.map(([path, bytes]) => [path.slice(top.length), bytes]);
  return files.map(([path, bytes]) => [path.replace(/^src\/(main|test)\/(java|resources)\/|^src\/(?=.*\.java$)/, ""), bytes]);
}

// What Python, Typst, OpenSCAD and the Calliope mini need beside their npm packages: Python's libraries, Typst's fonts, OpenSCAD itself, and parts of MakeCode. Everything is checked against its
// SHA-256 and kept in packages/*/downloads, which is not in Git. Called by scripts/build.mjs.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const fonts = "https://cdn.jsdelivr.net/gh/typst/typst-assets@v0.14.0/files/fonts/";
const FONTS = JSON.parse(fs.readFileSync(path.join(root, "scripts/fonts.json"), "utf8"));
const PYFLAKES = ["pyflakes.whl", "https://files.pythonhosted.org/packages/fd/52/98c9a0e4718abe887121279457bc7140115df22d714b7183880eb61e359f/pyflakes-4.1.0-py2.py3-none-any.whl", "b2e05e6bac8e49b67be2a6ffa63422c60f7193fc72e8180255907b41ec997dc1"];
/** What programs can import, and jedi, which completes them. What these need comes with them. */
const LIBRARIES = ["numpy", "pandas", "matplotlib", "pillow", "pygame-ce", "sympy", "jedi", "micropip"];

const sum = bytes => createHash("sha256").update(bytes).digest("hex");
async function get(folder, [name, url, sha256]) {
  const file = path.join(folder, name);
  if (fs.existsSync(file) && sum(fs.readFileSync(file)) === sha256) return;
  console.log("getting", url);
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
  const bytes = Buffer.from(await answer.arrayBuffer());
  if (sum(bytes) !== sha256) throw new Error(`${url} is not the file that was expected: ${sum(bytes)}`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bytes);
}

/** Python's libraries; returns the folder, the names of the files, and Pyodide's list of packages with only these. */
export async function pythonPackages() {
  const folder = path.join(root, "packages/python/downloads"), pyodide = path.join(root, "packages/python/node_modules/pyodide"), lock = JSON.parse(fs.readFileSync(path.join(pyodide, "pyodide-lock.json"), "utf8")), { version } = JSON.parse(fs.readFileSync(path.join(pyodide, "package.json"), "utf8"));
  const wanted = new Map(), add = name => {
    if (wanted.has(name)) return;
    const p = lock.packages[name];
    if (!p) throw new Error(`Pyodide ${version} has no package ${name}`);
    wanted.set(name, p);
    p.depends.forEach(d => add(d.toLowerCase()));
  };
  LIBRARIES.forEach(add);
  const files = [...wanted.values()].map(p => [p.file_name, `https://cdn.jsdelivr.net/pyodide/v${version}/full/${p.file_name}`, p.sha256]);
  for (const f of [...files, PYFLAKES]) await get(folder, f);
  return { folder, files: [...files.map(f => f[0]), PYFLAKES[0]], lock: { ...lock, packages: Object.fromEntries(wanted) } };
}

/** OpenSCAD's own build for browsers, PythonSCAD's, two of its libraries, and the font for text(). */
const OPENSCAD = [
  ["openscad.zip", "https://files.openscad.org/snapshots/OpenSCAD-2026.10.08-WebAssembly-web.zip", "274c0e725733efea09e99b1186ebafe50ce799b8c8353ad59d9e72a6b9c76ab1"],
  ["BOSL2.zip", "https://cdn.openpatch.org/runtime-archives/openscad/2026.10.08/BOSL2.zip", "c43af5a6aa1d41f18d121dc742d321f6eef5bda046c2001c9c69812fa0ba7776"],
  ["MCAD.zip", "https://cdn.openpatch.org/runtime-archives/openscad/2026.10.08/MCAD.zip", "03b979460d926ce56d357cfdea4721dd414d0b944e2cb27b1035b3e21cb759f6"],
  ["pythonscad.zip", "https://github.com/pythonscad/pythonscad/releases/download/v1.2.2/pythonscad-v1.2.2-wasm.zip", "dd1c60505ccec8c2f22f6f86205180c490a0401c3f67463738bd64e96c16a715"],
  ["Roboto-Regular.ttf", "https://fonts.gstatic.com/s/roboto/v32/KFOmCnqEu92Fr1Me5Q.ttf", "791aba3a80c988031de40920e6805746129ccab8774cbfdd75838a550087c3db"],
];
export async function openscadParts() {
  const folder = path.join(root, "packages/openscad/downloads");
  for (const f of OPENSCAD) await get(folder, f);
  return folder;
}

export async function typstFonts() {
  const folder = path.join(root, "packages/typst/downloads");
  for (const [name, sha256] of Object.entries(FONTS)) await get(folder, [name, fonts + name, sha256]);
  return { folder, files: Object.keys(FONTS) };
}

/**
 * MakeCode's compiler and simulator as they are on npm (not as packages: they would bring half a gigabyte along), the sources of its blocks,
 * and the firmware into which programs are written. The names of the two firmware files are what the compiler asks for with the libraries in
 * packages/calliope/src/project.js: other libraries need other files.
 */
const MAKECODE = [
  ["pxt-core.tgz", "https://registry.npmjs.org/pxt-core/-/pxt-core-13.3.1.tgz", "28a3bf194893bf3e3b8cd1da0ce5c1a7a0599e1e4529a2c4523de38405ba049f"],
  ["pxt-calliopemini.tgz", "https://registry.npmjs.org/pxt-calliopemini/-/pxt-calliopemini-9.1.2.tgz", "17ae8f0c83438eab81ff4ce5822ada09db8e5a20fd02cf59581bbb4c69cfaa25"],
  ...[["cb6c1be750edd5d01561c484a16d6e3b41b57d15b8d745d73bafba1a2cff0ea7", "dd6562571c64afe54de4a3c4687cbb003067a49a3210704bfef46a23eeacd484"], ["411a920db1031b20f77b35e9d57b1d5d728b86f579064e7fdb4df207fc91cd09", "e91d61ce6b33e13506112927beeb0c253b7cf21eaf866c6cb5419bc62883a401"]].map(([name, sha256]) => [`firmware/${name}.hex`, `https://cdn.makecode.com/compile/${name}.hex`, sha256]),
];
const BLOCKS = JSON.parse(fs.readFileSync(path.join(root, "scripts/pxtblocks.json"), "utf8"));
export async function makecodeParts() {
  const folder = path.join(root, "packages/calliope/downloads"), files = Object.entries(BLOCKS.files).map(([p, sha256]) => [`pxt/${p}`, `https://raw.githubusercontent.com/microsoft/pxt/${BLOCKS.commit}/${p}`, sha256]);
  for (const f of MAKECODE) await get(folder, f);
  for (let i = 0; i < files.length; i += 12) await Promise.all(files.slice(i, i + 12).map(f => get(folder, f)));
  return folder;
}
